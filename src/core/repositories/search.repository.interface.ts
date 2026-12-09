/**
 * ISearchRepository Interface
 * Data access contract for global search across multiple entity types
 */

import type {
  SearchEntityType,
  SearchResult,
} from "../domain/entities/search/search-result.entity";

export interface SearchOptions {
  /**
   * Entity types to search (if not specified, search all)
   */
  entityTypes?: SearchEntityType[];

  /**
   * Maximum number of results per entity type
   */
  limit?: number;

  /**
   * When set, workflow-request results are scoped to requests submitted by this user
   * (used when the caller has WORKFLOWS_REQUESTS_VIEW_OWN but not WORKFLOWS_REQUESTS_VIEW).
   */
  workflowRequestRequesterId?: string;
}

export interface ISearchRepository {
  /**
   * Search across configured entity types
   */
  searchAll(query: string, options?: SearchOptions): Promise<SearchResult[]>;
}
