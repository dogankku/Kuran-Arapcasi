"use client";
// Supabase hesabı ve eşitleme. CLOUD_ENABLED kapalıyken bu dosya hiç indirilmez.
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { mergeSnapshots, readSnapshot } from "@/lib/storage";
import type { Learner } from "@/components/app/useLearner";
import AuthModal, { type AuthUser } from "@/components/cloud/AuthModal";
import AccountModal from "@/components/cloud/AccountModal";

const toUser = (u: User): AuthUser => ({ id: u.id, email: u.email ?? "", username: (u.user_metadata?.username as string) || (u.email ?? "").split("@")[0] });

export default function CloudSync({ learner }: { learner: Learner }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [dialog, setDialog] = useState<"login" | "account" | "recovery" | null>(null);
  const [status, setStatus] = useState<"" | "kaydediliyor" | "kaydedildi" | "hata">("");
  const loadedFor = useRef<string | null>(null);
  const latest = useRef(learner.snapshot);
  latest.current = learner.snapshot;

  const load = useCallback(async (id: string) => {
    if (!supabase || loadedFor.current === id) return;
    const { data, error } = await supabase.from("user_progress").select("progress,streak,tutor").eq("id", id).maybeSingle();
    if (error) { setStatus("hata"); return; }
    loadedFor.current = id;
    if (data) learner.replace(mergeSnapshots(latest.current, readSnapshot({ ...data, name: latest.current.name })));
  }, [learner]);

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setDialog("recovery");
      setUser(session?.user ? toUser(session.user) : null);
      if (session?.user) void load(session.user.id);
      else loadedFor.current = null;
    });
    return () => subscription.unsubscribe();
  }, [load]);

  // Değişiklikler 1,5 saniye sakinleşince yazılır; uzak kayıt okunmadan üzerine yazılmaz
  useEffect(() => {
    if (!supabase || !user || loadedFor.current !== user.id) return;
    const client = supabase;
    const timer = setTimeout(async () => {
      setStatus("kaydediliyor");
      const { progress, streak, tutor } = latest.current;
      const { error } = await client.from("user_progress").upsert({ id: user.id, progress, streak, tutor, updated_at: new Date().toISOString() });
      setStatus(error ? "hata" : "kaydedildi");
    }, 1500);
    return () => clearTimeout(timer);
  }, [learner.snapshot, user]);

  const logout = async () => { await supabase?.auth.signOut(); setUser(null); setDialog(null); };
  return (
    <>
      <p className="text-center text-sm text-muted mt-6">
        {user ? <><button type="button" onClick={() => setDialog("account")} className="underline">{user.username}</button>{status && ` · ${status}`}</>
          : <button type="button" onClick={() => setDialog("login")} className="underline">Giriş yap, ilerlemen bütün cihazlarında aynı olsun</button>}
      </p>
      {dialog === "login" && !user && <AuthModal onSuccess={u => { setUser(u); setDialog(null); void load(u.id); }} onClose={() => setDialog(null)} />}
      {(dialog === "account" || dialog === "recovery") && (
        <AccountModal user={user} mode={dialog} onClose={() => setDialog(null)} onLogout={logout} onUsernameChange={name => setUser(u => (u ? { ...u, username: name } : u))} />
      )}
    </>
  );
}
