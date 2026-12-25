export interface WatchlistItem {
  id: string;
  ticker: string;
  companyName: string;
  notes: string | null;
  addedAt: string;
}

export interface WatchlistSettings {
  watchlistEmail: string | null;
  watchlistEnabled: boolean;
}

export interface WatchlistResponse {
  items: WatchlistItem[];
  settings: WatchlistSettings;
}

export interface AddWatchlistItemRequest {
  ticker: string;
  companyName: string;
  notes?: string;
}

export interface PatchWatchlistItemRequest {
  notes?: string | null;
}

export interface PatchWatchlistSettingsRequest {
  watchlistEmail?: string | null;
  watchlistEnabled?: boolean;
}
