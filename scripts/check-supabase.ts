import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

dotenv.config()

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase URL or Anon key missing in .env')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function checkConnection() {
  const { data, error } = await supabase.from('groups').select('*').limit(1)
  if (error) {
    console.error('Connection failed:', error.message)
  } else {
    console.log('Connection successful! Found groups:', data.length)
  }
}

checkConnection()
