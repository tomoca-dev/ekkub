import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

dotenv.config()

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing keys')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function testSignup() {
  const testPhone = '+251900000000'
  const testPass = 'Password123!'
  
  console.log('Testing native phone signup for:', testPhone)
  
  const { data, error } = await supabase.auth.signUp({
    phone: testPhone,
    password: testPass,
  })
  
  if (error) {
    console.error('Signup error:', error.message, error.status)
  } else {
    console.log('Signup success (user might need confirmation):', data.user?.id)
    if (data.session) {
      console.log('Session created! Phone confirmation is likely DISABLED.')
    } else {
      console.log('No session created. Phone confirmation is likely ENABLED.')
    }
  }
}

testSignup()
