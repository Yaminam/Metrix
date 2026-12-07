# Supabase auth email templates

Paste each file into Supabase Dashboard > Authentication > Emails (Email Templates):

| File | Template | Subject suggestion |
|---|---|---|
| confirm-signup.html | Confirm signup | Confirm your email for MentionIndex |
| reset-password.html | Reset password | Reset your MentionIndex password |
| magic-link.html | Magic link | Your MentionIndex sign-in link |
| change-email.html | Change email address | Confirm your new email |

For these to send from your own domain (and not Supabase's rate-limited default), also set
Authentication > SMTP Settings to your Resend SMTP details (host smtp.resend.com, port 465,
user `resend`, password = your Resend API key, sender = the same address as `EMAIL_FROM`).
