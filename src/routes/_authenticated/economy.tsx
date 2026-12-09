import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import { walletQuery, inventoryQuery, transactionsQuery } from "@/features/economy/queries";
import { WalletPanel } from "@/components/game/wallet-panel";
import { InventoryPanel } from "@/components/game/inventory-panel";
import { TransferPanel } from "@/components/game/transfer-panel";
import { TransactionsPanel } from "@/components/game/transactions-panel";
import { LocalEconomyPanel } from "@/components/game/local-economy-panel";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/economy")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(charactersQuery)]),
  head: () =>
    pageHead(
      "Economia de Eldoria",
      "Compre no local atual, resgate recompensas e gerencie moedas e itens.",
      sceneUrl,
    ),
  component: Economy,
});

function EconomyContent({
  characterId,
  character,
  otherCharacter,
}: {
  characterId: string;
  character: { id: string; name: string; level: number };
  otherCharacter: { id: string; name: string; level: number } | undefined;
}) {
  const wallet = useSuspenseQuery(walletQuery(characterId));
  const inventory = useSuspenseQuery(inventoryQuery(characterId));
  const transactions = useSuspenseQuery(transactionsQuery(characterId));

  return (
    <div className="economy-grid">
      <div className="economy-main">
        <WalletPanel result={wallet.data} />
        <LocalEconomyPanel characterId={characterId} />
        <InventoryPanel result={inventory.data} />
        <TransactionsPanel result={transactions.data} />
      </div>
      <aside className="economy-side">
        {otherCharacter ? (
          <TransferPanel
            fromCharacterId={characterId}
            toCharacterId={otherCharacter.id}
            fromCharacterName={character.name}
            toCharacterName={otherCharacter.name}
          />
        ) : (
          <p className="form-status">Adicione outro personagem para transferir moeda entre eles.</p>
        )}
      </aside>
    </div>
  );
}

function Economy() {
  const characters = useSuspenseQuery(charactersQuery);
  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(characters.data.characters, search.character),
  );

  const character = characters.data.characters.find((c) => c.id === characterId);
  const otherCharacter = characters.data.characters.find((c) => c.id !== characterId);

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Cofre do reino</div>
          <h1>Economia</h1>
          <p>Compre no local atual, resgate recompensas e gerencie moedas e itens.</p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">Moedas, itens e loja do local</span>
              <h2>Seu patrimônio</h2>
              <p>Loja do local atual, recompensas de combate, moedas, itens e transferências.</p>
            </div>
          </div>

          {characters.data.characters.length === 0 ? (
            <div className="empty-state">
              <h2>Nenhum personagem</h2>
              <p>Crie um personagem para começar a gerenciar sua economia.</p>
              <Button asChild>
                <Link to="/characters/new">Criar meu personagem</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="character-picker">
                <span className="section-label">Personagem</span>
                {characters.data.characters.map((c) => (
                  <Button
                    key={c.id}
                    type="button"
                    variant={c.id === characterId ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCharacterId(c.id)}
                  >
                    {c.name} (nível {c.level})
                  </Button>
                ))}
              </div>

              {characterId && character ? (
                <EconomyContent
                  characterId={characterId}
                  character={character}
                  otherCharacter={otherCharacter}
                />
              ) : null}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
