/**
 * Global Search Use Case
 *
 * Business logic for searching across multiple entity types.
 * Returns permission- and feature-flag-aware search results.
 */

import { injectable, inject } from "inversify";
import { DI_TOKENS } from "@/di/types";
import { LogExecution } from "@/lib/decorators";
import type { ISearchRepository } from "@/core/repositories/search.repository.interface";
import type {
  SearchEntityType,
  SearchResult,
} from "@/core/domain/entities/search/search-result.entity";

export interface GlobalSearchInput {
  query: string;
  entityTypes?: SearchEntityType[];
  limit?: number;
  workflowRequestRequesterId?: string;
}

@injectable()
export class GlobalSearchUseCase {
  constructor(
    @inject(DI_TOKENS.ISearchRepository)
    private readonly searchRepository: ISearchRepository,
  ) {}

  /**
   * Execute global search across configured entity types
   */
  @LogExecution("search.global")
  async execute(input: GlobalSearchInput): Promise<SearchResult[]> {
    const trimmedQuery = input.query.trim();
    if (trimmedQuery.length < 2) {
      return [];
    }

    return this.searchRepository.searchAll(trimmedQuery, {
      entityTypes: input.entityTypes,
      limit: input.limit ?? 5,
      workflowRequestRequesterId: input.workflowRequestRequesterId,
    });
  }
}
