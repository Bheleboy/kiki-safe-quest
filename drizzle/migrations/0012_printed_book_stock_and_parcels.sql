-- Printed book: stock, parcels and fulfilment. Additive only.

INSERT INTO public.app_settings (key, value) VALUES ('book_copies_in_stock', '50'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE public.book_shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  recipient_name text,
  phone text,
  address_line1 text,
  address_line2 text,
  suburb text,
  city text,
  province text,
  postal_code text,
  delivery_method text CHECK (delivery_method IS NULL OR delivery_method IN ('door','locker')),
  locker_code text,
  courier text,
  waybill text,
  tracking_url text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_transit','delivered')),
  shipment_group_id uuid,
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX book_shipments_user_id_idx ON public.book_shipments (user_id, created_at DESC);
CREATE INDEX book_shipments_status_idx ON public.book_shipments (status);

GRANT SELECT ON public.book_shipments TO authenticated;
GRANT ALL ON public.book_shipments TO service_role;
ALTER TABLE public.book_shipments ENABLE ROW LEVEL SECURITY;
CREATE POLICY require_registered_session ON public.book_shipments AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.session_is_registered()) WITH CHECK (public.session_is_registered());
CREATE POLICY "Users read own book shipments, admins read all" ON public.book_shipments FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.is_admin((select auth.uid()))));

-- Public settings: also say whether the printed book is sold out (a yes or no, never the stock number).
CREATE OR REPLACE FUNCTION public.public_site_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'maintenance_mode', coalesce((SELECT value = 'true'::jsonb FROM public.app_settings WHERE key = 'maintenance_mode'), false),
    'paywall_enabled', coalesce((SELECT value = 'true'::jsonb FROM public.app_settings WHERE key = 'paywall_enabled'), false),
    'book_sold_out', coalesce((SELECT jsonb_typeof(value) = 'number' AND (value #>> '{}')::numeric < 1 FROM public.app_settings WHERE key = 'book_copies_in_stock'), false),
    'prices', (
      SELECT jsonb_build_object(
        'family_pass_cents', value->'family_pass_cents',
        'launch_family_pass_cents', value->'launch_family_pass_cents',
        'launch_limit', value->'launch_limit',
        'kit_cents', coalesce(value->'kit_cents', value->'extra_kit_cents'),
        'book_cents', value->'book_cents',
        'delivery_locker_cents', value->'delivery_locker_cents',
        'delivery_door_cents', value->'delivery_door_cents'
      )
      FROM public.app_settings WHERE key = 'prices'
    ),
    'receipt_business_name', (SELECT value FROM public.app_settings WHERE key = 'receipt_business_name'),
    'support_email', (SELECT value FROM public.app_settings WHERE key = 'support_email')
  )
$function$;

-- Fulfilment: a printed book order creates a parcel and takes one copy off stock, and grants no PDF.
-- Pass and kit handling is unchanged. Book orders without the print marker (older PDF orders) behave as before.
CREATE OR REPLACE FUNCTION public.fulfill_warrior_pass_order(_order_id uuid, _payment_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  o public.orders%ROWTYPE;
  kid uuid;
  added int;
  kits_added int := 0;
  printed_book boolean := false;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found';
  END IF;
  IF o.status = 'paid' THEN
    RETURN false;
  END IF;

  UPDATE public.orders
     SET status = 'paid', paid_at = now(), provider_payment_id = _payment_id, updated_at = now()
   WHERE id = _order_id;

  IF o.kind = 'family_pass' THEN
    INSERT INTO public.entitlements (user_id, kind, source, order_id)
    VALUES (o.user_id, 'family_pass', 'purchase', o.id)
    ON CONFLICT (user_id, kind) DO UPDATE
      SET source = 'purchase', order_id = EXCLUDED.order_id, revoked_at = NULL, granted_at = now()
      WHERE public.entitlements.revoked_at IS NOT NULL;

    -- Older orders only: new orders never set included_kit_child_id.
    IF o.included_kit_child_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.children c WHERE c.id = o.included_kit_child_id AND c.parent_id = o.user_id
    ) THEN
      INSERT INTO public.armour_kits (user_id, child_id, order_id, included_in_pass, status)
      VALUES (o.user_id, o.included_kit_child_id, o.id, true, 'locked')
      ON CONFLICT (child_id) DO NOTHING;
      GET DIAGNOSTICS added = ROW_COUNT;
      kits_added := kits_added + added;
    END IF;
  END IF;

  IF o.kind = 'book' THEN
    printed_book := coalesce(o.metadata->>'book_format', '') = 'print';
    IF printed_book THEN
      -- One parcel per paid order, addressed to the delivery details saved at checkout.
      INSERT INTO public.book_shipments (order_id, user_id, recipient_name, phone, address_line1, address_line2,
                                         suburb, city, province, postal_code, delivery_method, locker_code)
      SELECT o.id, o.user_id, d.recipient_name, d.phone, d.address_line1, d.address_line2,
             d.suburb, d.city, d.province, d.postal_code, d.delivery_method, d.locker_code
        FROM (SELECT 1) one
        LEFT JOIN public.delivery_profiles d ON d.user_id = o.user_id
      ON CONFLICT (order_id) DO NOTHING;
      GET DIAGNOSTICS added = ROW_COUNT;
      -- Take the copy off stock. Never below zero; a sale is never undone for stock.
      IF added > 0 THEN
        UPDATE public.app_settings
           SET value = to_jsonb(GREATEST((value #>> '{}')::int - 1, 0)), updated_at = now()
         WHERE key = 'book_copies_in_stock' AND jsonb_typeof(value) = 'number';
      END IF;
    ELSE
      INSERT INTO public.entitlements (user_id, kind, source, order_id)
      VALUES (o.user_id, 'book', 'purchase', o.id)
      ON CONFLICT (user_id, kind) DO UPDATE
        SET source = 'purchase', order_id = EXCLUDED.order_id, revoked_at = NULL, granted_at = now()
        WHERE public.entitlements.revoked_at IS NOT NULL;
    END IF;
  END IF;

  FOREACH kid IN ARRAY o.extra_kit_child_ids LOOP
    IF EXISTS (SELECT 1 FROM public.children c WHERE c.id = kid AND c.parent_id = o.user_id) THEN
      INSERT INTO public.armour_kits (user_id, child_id, order_id, included_in_pass, status)
      VALUES (o.user_id, kid, o.id, false, 'locked')
      ON CONFLICT (child_id) DO NOTHING;
      GET DIAGNOSTICS added = ROW_COUNT;
      kits_added := kits_added + added;
    END IF;
  END LOOP;

  -- Take the paid kits off stock. Never below zero; a sale is never undone for stock.
  IF kits_added > 0 THEN
    UPDATE public.app_settings
       SET value = to_jsonb(GREATEST((value #>> '{}')::int - kits_added, 0)), updated_at = now()
     WHERE key = 'kits_in_stock' AND jsonb_typeof(value) = 'number';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, related_id)
  VALUES (
    o.user_id,
    CASE WHEN printed_book THEN 'book_order_confirmed' WHEN o.kind = 'book' THEN 'family_library_unlocked' ELSE 'warrior_pass_unlocked' END,
    CASE
      WHEN o.kind = 'family_pass' THEN 'Warrior Pass unlocked'
      WHEN printed_book THEN 'Printed book order confirmed'
      WHEN o.kind = 'book' THEN 'Family library unlocked'
      ELSE 'Armour Kit confirmed'
    END,
    CASE
      WHEN o.kind = 'family_pass' AND kits_added > 0 THEN 'Every lesson is now open for every child in your family. Each Armour Kit is posted when that child finishes the course.'
      WHEN o.kind = 'family_pass' THEN 'Every lesson is now open for every child in your family.'
      WHEN printed_book THEN 'Your printed copy of Kiki''s Armour of God, Premium Edition will be posted to you. We will email you the tracking details when it is sent.'
      WHEN o.kind = 'book' THEN 'Kiki''s Armour of God, Premium Edition is ready to download in your Family library.'
      ELSE 'Your Armour Kit order is confirmed. Each kit is posted when that child finishes the course.'
    END,
    o.id
  );

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.fulfill_warrior_pass_order(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fulfill_warrior_pass_order(uuid, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_warrior_pass_order(uuid, text) TO service_role;