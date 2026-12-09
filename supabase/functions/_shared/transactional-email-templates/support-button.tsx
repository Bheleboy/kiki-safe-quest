/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Button, Text } from 'npm:@react-email/components@0.0.22'
import { supportMailto } from '../warrior-pass.ts'

// These emails go out from a no-reply address, so parents are never asked to reply.
// Instead they get this line and a button that opens a message to the support inbox.
export const SupportButton = ({ supportEmail, subject }: { supportEmail?: string; subject: string }) => (
  <>
    <Text style={text}>Something not right? Send us a message and we'll help.</Text>
    <Button style={button} href={supportMailto(supportEmail, subject)}>Send us a message</Button>
  </>
)

const text = { fontSize: '15px', color: '#636b75', lineHeight: '1.6', margin: '0 0 20px' }
// Same brand button as the sign-up and password emails.
const button = {
  backgroundColor: '#d97b2a',
  color: '#ffffff',
  fontSize: '14px',
  fontWeight: 'bold' as const,
  fontFamily: "'Oswald', Arial, sans-serif",
  borderRadius: '12px',
  padding: '14px 28px',
  textDecoration: 'none',
  textTransform: 'uppercase' as const,
  letterSpacing: '1px',
}
