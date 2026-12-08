import { describe, expect, it } from "vitest";
import {
  authorizeAbandonQuest,
  authorizeAcceptQuest,
  authorizeClaimQuest,
  clampQuestProgress,
  deliverQuestState,
  nextQuestProgress,
  questObjectiveLabel,
  questRewardLabel,
} from "@/features/quests/rules";

describe("quest rules", () => {
  it("advances defeat progress only while active and caps at the objective", () => {
    expect(nextQuestProgress({ status: "active", progress: 0, objectiveQuantity: 3 })).toEqual({
      progress: 1,
      status: "active",
    });
    expect(nextQuestProgress({ status: "active", progress: 2, objectiveQuantity: 3 })).toEqual({
      progress: 3,
      status: "completed",
    });
    expect(nextQuestProgress({ status: "claimed", progress: 3, objectiveQuantity: 3 })).toEqual({
      progress: 3,
      status: "claimed",
    });
    expect(nextQuestProgress({ status: "abandoned", progress: 0, objectiveQuantity: 1 })).toEqual({
      progress: 0,
      status: "abandoned",
    });
    expect(clampQuestProgress(99, 3)).toBe(3);
    expect(clampQuestProgress(-2, 3)).toBe(0);
  });

  it("syncs deliver quests with real inventory in both directions before claim", () => {
    expect(
      deliverQuestState({ status: "active", inventoryQuantity: 1, objectiveQuantity: 2 }),
    ).toEqual({ progress: 1, status: "active" });
    expect(
      deliverQuestState({ status: "active", inventoryQuantity: 5, objectiveQuantity: 2 }),
    ).toEqual({ progress: 2, status: "completed" });
    expect(
      deliverQuestState({ status: "completed", inventoryQuantity: 0, objectiveQuantity: 2 }),
    ).toEqual({ progress: 0, status: "active" });
    expect(
      deliverQuestState({ status: "claimed", inventoryQuantity: 0, objectiveQuantity: 2 }).status,
    ).toBe("claimed");
  });

  it("accepts only available/abandoned quests at the required level and place", () => {
    const base = {
      characterLevel: 2,
      requiredLevel: 2,
      characterLocationId: "praca-do-juramento",
      startLocationId: "praca-do-juramento",
    };
    expect(authorizeAcceptQuest({ ...base, status: "available" })).toEqual({ ok: true });
    expect(authorizeAcceptQuest({ ...base, status: "abandoned" })).toEqual({ ok: true });
    expect(authorizeAcceptQuest({ ...base, status: "active" }).ok).toBe(false);
    expect(authorizeAcceptQuest({ ...base, status: "claimed" }).ok).toBe(false);
    expect(authorizeAcceptQuest({ ...base, status: "available", characterLevel: 1 }).ok).toBe(
      false,
    );
    expect(
      authorizeAcceptQuest({
        ...base,
        status: "available",
        characterLocationId: "floresta-sussurrante",
      }).ok,
    ).toBe(false);
  });

  it("abandons only active quests and claims only completed ones, once", () => {
    expect(authorizeAbandonQuest("active")).toEqual({ ok: true });
    expect(authorizeAbandonQuest("completed").ok).toBe(false);
    expect(authorizeClaimQuest({ status: "completed", progress: 1, objectiveQuantity: 1 })).toEqual(
      { ok: true },
    );
    expect(authorizeClaimQuest({ status: "active", progress: 1, objectiveQuantity: 1 }).ok).toBe(
      false,
    );
    expect(authorizeClaimQuest({ status: "completed", progress: 0, objectiveQuantity: 1 }).ok).toBe(
      false,
    );
    expect(authorizeClaimQuest({ status: "claimed", progress: 1, objectiveQuantity: 1 })).toEqual({
      ok: false,
      reason: "Esta recompensa já foi resgatada",
    });
  });

  it("labels objectives and rewards deterministically", () => {
    expect(
      questObjectiveLabel({
        objectiveType: "defeat_monster",
        objectiveQuantity: 3,
        targetMonsterName: "Lobo Sussurrante",
        targetLocationName: null,
        targetItemName: null,
      }),
    ).toBe("Derrote 3× Lobo Sussurrante");
    expect(
      questObjectiveLabel({
        objectiveType: "visit_location",
        objectiveQuantity: 1,
        targetMonsterName: null,
        targetLocationName: "Porto de Brumavale",
        targetItemName: null,
      }),
    ).toBe("Visite Porto de Brumavale");
    expect(
      questRewardLabel({
        rewardCoins: 30,
        rewardXp: 40,
        rewardItemName: "Poção de cura menor",
        rewardItemQuantity: 1,
      }),
    ).toBe("30 moedas · 40 XP · 1× Poção de cura menor");
  });
});
