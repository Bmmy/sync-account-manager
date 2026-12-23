import React, { useMemo, useState } from "react";
import {
  Plus,
  Search,
  Tag,
  Star,
  X,
  Trash2,
  Edit2,
  Check,
  Users,
} from "lucide-react";
import { AccountCard } from "../components/AccountCard";
import type { Account, AccountGroup, AccountTag } from "../types";

interface AccountsPageProps {
  accounts: Account[];
  tags: AccountTag[];
  groups: AccountGroup[];
  compact: boolean;
  selectedAccountId: string | null;
  onSelectAccount: (id: string) => void;
  onAddAccount: () => void;
  onLaunch: (acc: Account) => void;
  onFocus: (pid: number) => void;
  onClose: (pid: number) => void;
  onToggleFavorite: (acc: Account) => void;
  onSetMain: (acc: Account) => void;
  onEdit: (acc: Account) => void;
  onRefresh: (acc: Account) => void;
  onDelete: (acc: Account) => void;
  onReorderFavorites: (orderedIds: string[]) => void;
  onCreateTag: (name: string, color: string) => Promise<void>;
  onUpdateTag: (id: string, name: string, color: string) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
}

const TAG_COLORS = [
  "#9333EA",
  "#A855F7",
  "#7C3AED",
  "#6366F1",
  "#C084FC",
  "#EC4899",
  "#10B981",
  "#F59E0B",
];

export const AccountsPage: React.FC<AccountsPageProps> = ({
  accounts,
  tags,
  groups,
  compact,
  selectedAccountId,
  onSelectAccount,
  onAddAccount,
  onLaunch,
  onFocus,
  onClose,
  onToggleFavorite,
  onSetMain,
  onEdit,
  onRefresh,
  onDelete,
  onReorderFavorites,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "running" | "offline" | "favorites">("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [showTagMgr, setShowTagMgr] = useState(false);

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#9333EA");
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagName, setEditingTagName] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (statusFilter === "running" && !acc.isRunning) return false;
      if (statusFilter === "offline" && acc.isRunning) return false;
      if (statusFilter === "favorites" && !acc.isFavorite) return false;
      if (tagFilter !== "all" && !acc.tags.includes(tagFilter)) return false;
      if (groupFilter !== "all") {
        const grp = groups.find((g) => g.id === groupFilter);
        if (!grp || !grp.accountIds.includes(acc.id)) return false;
      }
      if (!q) return true;
      const tagNames = tags
        .filter((t) => acc.tags.includes(t.id))
        .map((t) => t.name.toLowerCase())
        .join(" ");
      return (
        acc.username.toLowerCase().includes(q) ||
        acc.displayName.toLowerCase().includes(q) ||
        String(acc.userId ?? "").includes(q) ||
        tagNames.includes(q)
      );
    });
  }, [accounts, search, statusFilter, tagFilter, groupFilter, groups, tags]);

  const pinnedFavorites = useMemo(
    () =>
      filtered
        .filter((a) => a.isFavorite)
        .sort((a, b) => a.favoriteOrder - b.favoriteOrder),
    [filtered]
  );

  const regularAccounts = useMemo(
    () => filtered.filter((a) => !a.isFavorite),
    [filtered]
  );

  const handleMoveFav = (acc: Account, dir: "up" | "down") => {
    const allFavs = accounts
      .filter((a) => a.isFavorite)
      .sort((a, b) => a.favoriteOrder - b.favoriteOrder)
      .map((a) => a.id);
    const idx = allFavs.indexOf(acc.id);
    if (idx === -1) return;
    const swapIdx = dir === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= allFavs.length) return;
    [allFavs[idx], allFavs[swapIdx]] = [allFavs[swapIdx], allFavs[idx]];
    onReorderFavorites(allFavs);
  };

  const handleAddTag = async () => {
    if (!newTagName.trim()) return;
    await onCreateTag(newTagName.trim(), newTagColor);
    setNewTagName("");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-white tracking-tight">
            Accounts
          </h1>
          <p className="text-[13.5px] text-[#929292] mt-0.5">
            {accounts.length} saved account(s) &middot; Search, tag, pin, and launch instantly.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowTagMgr((v) => !v)}
            className="sync-btn-secondary px-4 py-2.5 text-[13px] flex items-center gap-2"
          >
            <Tag className="w-4 h-4 text-white" />
            Manage Tags
          </button>
          <button
            onClick={onAddAccount}
            className="sync-btn-primary px-4 py-2.5 text-[13px] flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Account
          </button>
        </div>
      </div>

      {/* Inline Tag Manager */}
      {showTagMgr && (
        <div className="sync-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[14.5px] font-bold text-white flex items-center gap-2">
              <Tag className="w-4 h-4 text-white" />
              Custom Tags
            </h3>
            <button
              onClick={() => setShowTagMgr(false)}
              className="text-[#929292] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2.5 items-center">
            <input
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddTag()}
              placeholder="New tag name..."
              className="sync-input px-3.5 py-2 text-[13px] w-56"
            />
            <div className="flex items-center gap-1.5">
              {TAG_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setNewTagColor(c)}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    newTagColor === c ? "scale-110 ring-2 ring-white" : "opacity-75 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              onClick={handleAddTag}
              disabled={!newTagName.trim()}
              className="sync-btn-primary px-4 py-2 text-[12.5px]"
            >
              Create Tag
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <div
                key={tag.id}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0D0D0D] border border-white/[0.08]"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: tag.color }}
                />
                {editingTagId === tag.id ? (
                  <>
                    <input
                      value={editingTagName}
                      onChange={(e) => setEditingTagName(e.target.value)}
                      className="bg-transparent text-[12.5px] text-white outline-none w-24"
                      autoFocus
                    />
                    <button
                      onClick={async () => {
                        if (editingTagName.trim()) {
                          await onUpdateTag(tag.id, editingTagName.trim(), tag.color);
                        }
                        setEditingTagId(null);
                      }}
                      className="text-emerald-400 hover:text-emerald-300"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-[12.5px] font-medium text-white">
                      {tag.name}
                    </span>
                    <button
                      onClick={() => {
                        setEditingTagId(tag.id);
                        setEditingTagName(tag.name);
                      }}
                      className="text-[#929292] hover:text-white"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => onDeleteTag(tag.id)}
                      className="text-[#929292] hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-[#929292] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by username, display name, User ID, or tag..."
            className="sync-input w-full pl-10 pr-4 py-2.5 text-[13.5px]"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#929292] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center bg-[#0D0D0D] border border-white/[0.06] rounded-xl p-1">
          {(["all", "running", "offline", "favorites"] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setStatusFilter(mode)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold capitalize transition-colors ${
                statusFilter === mode
                  ? "bg-white/15 text-white"
                  : "text-[#929292] hover:text-white"
              }`}
            >
              {mode === "favorites" ? "Favourites" : mode}
            </button>
          ))}
        </div>

        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="sync-input px-3 py-2.5 text-[12.5px]"
        >
          <option value="all">All Tags</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        {groups.length > 0 && (
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="sync-input px-3 py-2.5 text-[12.5px]"
          >
            <option value="all">All Groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Empty State */}
      {accounts.length === 0 ? (
        <div className="sync-card p-12 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white mb-4">
            <Users className="w-7 h-7" />
          </div>
          <h3 className="text-[18px] font-bold text-white">No accounts yet</h3>
          <p className="text-[13.5px] text-[#929292] max-w-md mx-auto mt-1.5">
            Add your Roblox accounts by username or User ID to automatically load avatars,
            organize with tags and groups, and manage multi-instance launches.
          </p>
          <button
            onClick={onAddAccount}
            className="sync-btn-primary mt-6 px-5 py-2.5 text-[13.5px] inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Your First Account
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="sync-card p-10 text-center text-[13.5px] text-[#929292]">
          No accounts match your current search or filters.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Pinned Favourites */}
          {pinnedFavorites.length > 0 && (
            <section>
              <h2 className="text-[13px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2 mb-3">
                <Star className="w-3.5 h-3.5" fill="currentColor" />
                Pinned Favourites ({pinnedFavorites.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pinnedFavorites.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    account={acc}
                    tags={tags}
                    compact={compact}
                    isSelected={selectedAccountId === acc.id}
                    showReorder={pinnedFavorites.length > 1}
                    onSelect={() => onSelectAccount(acc.id)}
                    onLaunch={onLaunch}
                    onFocus={onFocus}
                    onClose={onClose}
                    onToggleFavorite={onToggleFavorite}
                    onSetMain={onSetMain}
                    onEdit={onEdit}
                    onRefresh={onRefresh}
                    onDelete={onDelete}
                    onMoveFavorite={handleMoveFav}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Other Accounts */}
          {regularAccounts.length > 0 && (
            <section>
              {pinnedFavorites.length > 0 && (
                <h2 className="text-[13px] font-bold uppercase tracking-wider text-[#929292] mb-3">
                  All Accounts ({regularAccounts.length})
                </h2>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {regularAccounts.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    account={acc}
                    tags={tags}
                    compact={compact}
                    isSelected={selectedAccountId === acc.id}
                    onSelect={() => onSelectAccount(acc.id)}
                    onLaunch={onLaunch}
                    onFocus={onFocus}
                    onClose={onClose}
                    onToggleFavorite={onToggleFavorite}
                    onSetMain={onSetMain}
                    onEdit={onEdit}
                    onRefresh={onRefresh}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
