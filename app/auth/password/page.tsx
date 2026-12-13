import { redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase-server'
import { PasswordForm } from './password-form'

export default async function PasswordPage() {
  const db = await supabaseServer()
  const user = (await db?.auth.getUser())?.data.user
  if (!user?.email || user.is_anonymous) redirect('/?auth=reset-error#account')
  return <main className="panel workspace-surface" style={{ maxWidth: '32rem', margin: '8vh auto', padding: '1.5rem' }}>
    <h1>Choose a new password</h1>
    <PasswordForm email={user.email} userId={user.id}/>
  </main>
}
