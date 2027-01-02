/**
 * Hesap ve cihazlar arası eşitleme yalnız Supabase anahtarları tanımlıysa açılır. Tanımlı değilken
 * bu kodların hiçbiri sayfaya yüklenmez; ilerleme cihazda durur ve yedek dosyasıyla taşınır.
 */
export const CLOUD_ENABLED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL
  && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);
