// Client-side mailer: sends emails through the Supabase Edge Function.
// SMTP credentials never live in the frontend — only in Supabase secrets.

const MAIL_FUNCTION = 'https://xtrbmxhfqjonuczoksew.supabase.co/functions/v1/send-contact-email';

export async function sendEmail({ to, subject, text, replyTo = '' }) {
  try {
    const res = await fetch(MAIL_FUNCTION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, text, replyTo }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
