export interface StorageHealth {
  backend: "gcs" | "local";
  healthy: boolean;
  message: string;
  responseTimeMs?: number;
}

export interface IStorageHealthService {
  check(): Promise<StorageHealth>;
}
