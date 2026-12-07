import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
const AuthContext=createContext<{user:User|null;ready:boolean;recovery:boolean}>({user:null,ready:false,recovery:false});
export function AuthProvider({children}:{children:ReactNode}) {
 const [user,setUser]=useState<User|null>(null); const [ready,setReady]=useState(false); const [recovery,setRecovery]=useState(false); const queryClient=useQueryClient(); const router=useRouter();
 useEffect(()=>{
  let active=true;
  if(window.location.hash.includes('type=recovery')) setRecovery(true);
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(event==='PASSWORD_RECOVERY') setRecovery(true);
   if(event==='SIGNED_OUT') {setUser(null); setRecovery(false);void queryClient.cancelQueries().then(()=>queryClient.clear());void router.invalidate();}
   if(event==='SIGNED_IN'||event==='USER_UPDATED'||event==='INITIAL_SESSION') {setUser(session?.user??null);if(event!=='INITIAL_SESSION'){void router.invalidate();void queryClient.invalidateQueries();}}
  });
  void supabase.auth.getUser().then(({data})=>{if(active){setUser(data.user);setReady(true);}}).catch(()=>{if(active)setReady(true);});
  return ()=>{active=false;subscription.unsubscribe();};
 },[queryClient,router]);
 return <AuthContext.Provider value={{user,ready,recovery}}>{children}</AuthContext.Provider>;
}
export const useIdentity=()=>useContext(AuthContext);
