"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type FolderOwnerChip = {
  userId: string;
  name: string | null;
  email: string | null;
};

function ownerLabel(owner: FolderOwnerChip): string {
  return owner.name?.trim() || owner.email || owner.userId;
}

export function FolderOwnersDialog({
  folderId,
  folderName,
  open,
  onOpenChange,
  onChanged,
}: {
  folderId: string | null;
  folderName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
}) {
  const [owners, setOwners] = useState<FolderOwnerChip[]>([]);
  const [candidates, setCandidates] = useState<FolderOwnerChip[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !folderId) return;
    const controller = new AbortController();
    async function load(search: string) {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (search.trim().length >= 2) params.set("q", search.trim());
        const response = await fetch(
          "/api/knowledge-base/folders/" +
            encodeURIComponent(folderId!) +
            "/owners" +
            (params.size ? "?" + params.toString() : ""),
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) throw new Error("Unable to load owners.");
        const data = (await response.json()) as {
          owners: FolderOwnerChip[];
          candidates: FolderOwnerChip[];
        };
        if (controller.signal.aborted) return;
        setOwners(data.owners);
        setCandidates(data.candidates ?? []);
      } catch (reason) {
        if (!controller.signal.aborted) {
          toast.error(
            reason instanceof Error ? reason.message : "Unable to load owners.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = window.setTimeout(
      () => {
        void load(query);
      },
      query ? 250 : 0,
    );
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, folderId, query]);

  async function addOwner(userId: string) {
    if (!folderId || busy) return;
    setBusy(true);
    try {
      const response = await fetch(
        "/api/knowledge-base/folders/" +
          encodeURIComponent(folderId) +
          "/owners",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId }),
        },
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error || "Unable to add owner.");
      }
      const data = (await response.json()) as { owners: FolderOwnerChip[] };
      setOwners(data.owners);
      setCandidates((prev) => prev.filter((c) => c.userId !== userId));
      toast.success("Co-owner added");
      onChanged?.();
    } catch (reason) {
      toast.error(
        reason instanceof Error ? reason.message : "Unable to add owner.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeOwner(userId: string) {
    if (!folderId || busy) return;
    if (owners.length <= 1) {
      toast.error("A folder must keep at least one owner.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        "/api/knowledge-base/folders/" +
          encodeURIComponent(folderId) +
          "/owners?userId=" +
          encodeURIComponent(userId),
        { method: "DELETE" },
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          data.error === "LAST_FOLDER_OWNER"
            ? "A folder must keep at least one owner."
            : data.error || "Unable to remove owner.",
        );
      }
      const data = (await response.json()) as { owners: FolderOwnerChip[] };
      setOwners(data.owners);
      toast.success("Owner removed");
      onChanged?.();
    } catch (reason) {
      toast.error(
        reason instanceof Error ? reason.message : "Unable to remove owner.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          if (!next) {
            setQuery("");
            setCandidates([]);
          }
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage owners</DialogTitle>
          <DialogDescription>
            Owners of “{folderName}” can manage this folder, its subfolders, and
            documents inside it.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Current owners</Label>
            {loading && owners.length === 0 ? (
              <p className="text-muted-foreground text-sm">Loading…</p>
            ) : owners.length === 0 ? (
              <p className="text-muted-foreground text-sm">No owners yet.</p>
            ) : (
              <ul className="space-y-2">
                {owners.map((owner) => (
                  <li
                    key={owner.userId}
                    className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {ownerLabel(owner)}
                      </p>
                      {owner.email && owner.name && (
                        <p className="text-muted-foreground truncate text-xs">
                          {owner.email}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={busy || owners.length <= 1}
                      aria-label={"Remove " + ownerLabel(owner)}
                      onClick={() => {
                        void removeOwner(owner.userId);
                      }}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="kb-owner-search">Add co-owner</Label>
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                id="kb-owner-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name or email…"
                className="pl-9"
                disabled={busy}
              />
            </div>
            {query.trim().length >= 2 && (
              <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-1">
                {loading ? (
                  <li className="text-muted-foreground px-2 py-1.5 text-xs">
                    Searching…
                  </li>
                ) : candidates.length === 0 ? (
                  <li className="text-muted-foreground px-2 py-1.5 text-xs">
                    No matching users
                  </li>
                ) : (
                  candidates.map((candidate) => (
                    <li key={candidate.userId}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void addOwner(candidate.userId);
                        }}
                        className="hover:bg-accent flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm"
                      >
                        <UserPlus className="size-3.5 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">
                          {ownerLabel(candidate)}
                        </span>
                        {candidate.email && candidate.name && (
                          <Badge
                            variant="outline"
                            className="max-w-[40%] truncate font-normal"
                          >
                            {candidate.email}
                          </Badge>
                        )}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
