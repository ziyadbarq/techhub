import { describe, it, expect, vi } from "vitest";
import { GlobalSearchUseCase } from "../global-search.use-case";
import type { ISearchRepository } from "@/core/repositories/search.repository.interface";
import { SearchResult } from "@/core/domain/entities/search/search-result.entity";

describe("GlobalSearchUseCase", () => {
  it("returns empty array when trimmed query is shorter than 2 characters", async () => {
    const mockRepo: ISearchRepository = {
      searchAll: vi.fn(),
    };
    const useCase = new GlobalSearchUseCase(mockRepo);

    expect(await useCase.execute({ query: "   " })).toEqual([]);
    expect(await useCase.execute({ query: " a " })).toEqual([]);
    expect(mockRepo.searchAll).not.toHaveBeenCalled();
  });

  it("forwards trimmed query, entityTypes, limit, and workflowRequestRequesterId", async () => {
    const sample = SearchResult.create({
      id: "asset-1",
      entityType: "asset",
      title: "BARQ-001",
      subtitle: "SN-123",
      metadata: null,
      url: "/assets/BARQ-001",
    });
    const mockRepo: ISearchRepository = {
      searchAll: vi.fn().mockResolvedValue([sample]),
    };
    const useCase = new GlobalSearchUseCase(mockRepo);

    const results = await useCase.execute({
      query: "  BARQ-001  ",
      entityTypes: ["asset", "workflow-request"],
      limit: 10,
      workflowRequestRequesterId: "user-42",
    });

    expect(results).toEqual([sample]);
    expect(mockRepo.searchAll).toHaveBeenCalledWith("BARQ-001", {
      entityTypes: ["asset", "workflow-request"],
      limit: 10,
      workflowRequestRequesterId: "user-42",
    });
  });
});
