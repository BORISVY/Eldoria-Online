import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { RpcReturns } from "@/integrations/rpc-returns";

type RpcName = keyof RpcReturns & keyof Database["public"]["Functions"];

// Chamada de função do backend com o formato de retorno detalhado do jogo.
// O tipo gerado automaticamente só descreve `Json`; aqui usamos RpcReturns.
export async function callRpc<N extends RpcName>(
  client: SupabaseClient<Database>,
  name: N,
  args: Record<string, unknown>,
): Promise<{ data: RpcReturns[N] | null; error: PostgrestError | null }> {
  const rpc = client.rpc.bind(client) as unknown as (
    fn: string,
    a: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: PostgrestError | null }>;
  const result = await rpc(name, args);
  return { data: result.data as RpcReturns[N] | null, error: result.error };
}
