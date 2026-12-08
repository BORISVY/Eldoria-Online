import { describe, expect, it } from "vitest";
import {
  authorizeJoinCampaign,
  authorizePublishCampaignEvent,
  canManageCampaign,
  canReadCampaignEvents,
  canTransitionCampaignStatus,
  canViewCampaign,
  hasCampaignCapacity,
  nextCampaignStatuses,
} from "@/features/campaigns/rules";

describe("campaign rules", () => {
  it("allows only forward status transitions and completed is terminal", () => {
    expect(canTransitionCampaignStatus("open", "active")).toBe(true);
    expect(canTransitionCampaignStatus("active", "paused")).toBe(true);
    expect(canTransitionCampaignStatus("paused", "active")).toBe(true);
    expect(canTransitionCampaignStatus("active", "open")).toBe(false);
    expect(nextCampaignStatuses("completed")).toEqual([]);
  });

  it("does not leak private campaigns to non-members", () => {
    expect(canViewCampaign({ visibility: "private", memberStatus: null })).toBe(false);
    expect(canViewCampaign({ visibility: "private", memberStatus: "removed" })).toBe(false);
    expect(canViewCampaign({ visibility: "private", memberStatus: "invited" })).toBe(true);
    expect(canViewCampaign({ visibility: "public", memberStatus: null })).toBe(true);
    expect(canReadCampaignEvents("pending")).toBe(false);
    expect(canReadCampaignEvents("active")).toBe(true);
  });

  it("routes public joins by policy and blocks removed members", () => {
    const base = {
      visibility: "public" as const,
      campaignStatus: "open" as const,
      memberStatus: null,
      activeMemberCount: 1,
      maxPlayers: 8,
    };
    expect(authorizeJoinCampaign({ ...base, joinPolicy: "approval" })).toEqual({
      ok: true,
      nextStatus: "pending",
    });
    expect(authorizeJoinCampaign({ ...base, joinPolicy: "open" })).toEqual({
      ok: true,
      nextStatus: "active",
    });
    expect(authorizeJoinCampaign({ ...base, joinPolicy: "open", memberStatus: "removed" }).ok).toBe(
      false,
    );
    expect(
      authorizeJoinCampaign({
        ...base,
        joinPolicy: "open",
        activeMemberCount: 8,
      }).ok,
    ).toBe(false);
  });

  it("only the active master narrates and manages", () => {
    const base = {
      memberStatus: "active" as const,
      campaignStatus: "active" as const,
      allowPlayerActions: true,
      contentLength: 20,
    };
    expect(
      authorizePublishCampaignEvent({ ...base, role: "master", eventType: "narration" }),
    ).toEqual({ ok: true });
    expect(
      authorizePublishCampaignEvent({ ...base, role: "player", eventType: "narration" }).ok,
    ).toBe(false);
    expect(authorizePublishCampaignEvent({ ...base, role: "player", eventType: "action" })).toEqual(
      { ok: true },
    );
    expect(canManageCampaign({ role: "master", memberStatus: "active" })).toBe(true);
    expect(canManageCampaign({ role: "player", memberStatus: "active" })).toBe(false);
  });

  it("blocks actions before activation, when paused, or when rules disable them", () => {
    const base = {
      role: "player" as const,
      memberStatus: "active" as const,
      eventType: "action" as const,
      allowPlayerActions: true,
      contentLength: 20,
    };
    expect(authorizePublishCampaignEvent({ ...base, campaignStatus: "open" }).ok).toBe(false);
    expect(authorizePublishCampaignEvent({ ...base, campaignStatus: "paused" }).ok).toBe(false);
    expect(
      authorizePublishCampaignEvent({
        ...base,
        campaignStatus: "active",
        allowPlayerActions: false,
      }).ok,
    ).toBe(false);
    expect(hasCampaignCapacity(7, 8)).toBe(true);
    expect(hasCampaignCapacity(8, 8)).toBe(false);
  });
});
