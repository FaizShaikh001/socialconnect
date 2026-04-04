import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://lcvahcpbjrnktinfwthl.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxjdmFoY3BianJua3RpbmZ3dGhsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUxODgzMDgsImV4cCI6MjA5MDc2NDMwOH0.8rOnSuE-NaeQW141cTde2Q78zLTmSbgk7iEsjDzZbOQ';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
