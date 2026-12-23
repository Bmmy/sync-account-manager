import React, { useState } from "react";
import {
  Plus,
  FolderKanban,
  Play,
  Square,
  Star,
  Trash2,
  Edit3,
  X,
} from "lucide-react";
import type { Account, AccountGroup } from "../types";

interface GroupsPageProps {
  accounts: Account[];
  groups: AccountGroup[];
  onCreateGroup: (
    name: string,
    description: string,
    color: string,
    accountIds: string[]
  ) => Promise<void>;
  onUpdateGroup: (
    id: string,
    name: string,
    description: string,
    color: string,
    accountIds: string[],
    isFavorite: boolean
  ) => Promise<void>;
  onDeleteGroup: (id: string) => Promise<void>;
  onLaunchGroup: (accountIds: string[]) => void;
  onCloseGroup: (groupId: string) => void;
}

const GROUP_COLORS = ["#9333EA", "#6D28D9", "#A855F7", "#6366F1", "#EC4899", "#10B981"];

export const GroupsPage: React.FC<GroupsPageProps> = ({
  accounts,
  groups,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onLaunchGroup,
  onCloseGroup,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AccountGroup | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#9333EA");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setColor("#9333EA");
    setSelectedIds([]);
    setModalOpen(true);
  };

  const openEdit = (g: AccountGroup) => {
    setEditing(g);
    setName(g.name);
    setDescription(g.description);
    setColor(g.color);
    setSelectedIds(g.accountIds);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    if (editing) {
      await onUpdateGroup(
        editing.id,
        name.trim(),
        description.trim(),
        color,
        selectedIds,
        editing.isFavorite
      );
    } else {
      await onCreateGroup(name.trim(), description.trim(), color, selectedIds);
    }
    setModalOpen(false);
  };

  const toggleAcc = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const sortedGroups = [...groups].sort(
    (a, b) => Number(b.isFavorite) - Number(a.isFavorite)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-white tracking-tight">
            Account Groups
          </h1>
          <p className="text-[13.5px] text-[#929292] mt-0.5">
            Organize accounts into squads to launch or close entire groups in one click.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="sync-btn-primary px-4 py-2.5 text-[13px] flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Create Group
        </button>
      </div>

      {sortedGroups.length === 0 ? (
        <div className="sync-card p-12 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white mb-4">
            <FolderKanban className="w-7 h-7" />
          </div>
          <h3 className="text-[18px] font-bold text-white">No groups yet</h3>
          <p className="text-[13.5px] text-[#929292] max-w-md mx-auto mt-1.5">
            Create groups like Farming, Trading, Main, or Testing to launch related accounts together.
          </p>
          <button
            onClick={openCreate}
            className="sync-btn-primary mt-6 px-5 py-2.5 text-[13px] inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Create Your First Group
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedGroups.map((group) => {
            const members = accounts.filter((a) => group.accountIds.includes(a.id));
            const runningMembers = members.filter((a) => a.isRunning).length;

            return (
              <div key={group.id} className="sync-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${group.color}25`,
                          border: `1px solid ${group.color}55`,
                          color: "#E9D5FF",
                        }}
                      >
                        <FolderKanban className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[16px] font-bold text-white truncate">
                          {group.name}
                        </h3>
                        <p className="text-[12px] text-[#929292] truncate">
                          {members.length} account(s) &middot; {runningMembers} running
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() =>
                          onUpdateGroup(
                            group.id,
                            group.name,
                            group.description,
                            group.color,
                            group.accountIds,
                            !group.isFavorite
                          )
                        }
                        className={`p-1.5 rounded-lg ${
                          group.isFavorite
                            ? "text-amber-400"
                            : "text-[#929292] hover:text-white"
                        }`}
                      >
                        <Star className="w-4 h-4" fill={group.isFavorite ? "currentColor" : "none"} />
                      </button>
                      <button
                        onClick={() => openEdit(group)}
                        className="p-1.5 rounded-lg text-[#929292] hover:text-white"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteGroup(group.id)}
                        className="p-1.5 rounded-lg text-[#929292] hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {group.description && (
                    <p className="mt-3 text-[12.5px] text-[#929292]">{group.description}</p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {members.length === 0 ? (
                      <span className="text-[12px] text-[#737373]">No accounts assigned</span>
                    ) : (
                      members.map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0D0D0D] border border-white/[0.06] text-[11.5px] font-medium text-white"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              m.isRunning ? "bg-emerald-400" : "bg-[#525263]"
                            }`}
                          />
                          {m.displayName}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-white/[0.05]">
                  <button
                    onClick={() => onLaunchGroup(group.accountIds)}
                    disabled={members.length === 0}
                    className="sync-btn-primary flex-1 py-2 text-[12.5px] flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Launch Group
                  </button>
                  <button
                    onClick={() => onCloseGroup(group.id)}
                    disabled={runningMembers === 0}
                    className="sync-btn-secondary px-4 py-2 text-[12.5px] flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Close ({runningMembers})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Group Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#101010] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-white">
                {editing ? "Edit Group" : "Create Account Group"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="text-[#929292] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
                  Group Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Trading Squad"
                  className="sync-input w-full px-3.5 py-2 text-[13.5px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
                  Description (Optional)
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description..."
                  className="sync-input w-full px-3.5 py-2 text-[13.5px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
                  Accent Color
                </label>
                <div className="flex gap-2">
                  {GROUP_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      className={`w-7 h-7 rounded-full ${
                        color === c ? "ring-2 ring-white scale-110" : "opacity-75"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
                  Members ({selectedIds.length})
                </label>
                {accounts.length === 0 ? (
                  <p className="text-[12.5px] text-[#737373]">No accounts added yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {accounts.map((acc) => {
                      const active = selectedIds.includes(acc.id);
                      return (
                        <button
                          key={acc.id}
                          onClick={() => toggleAcc(acc.id)}
                          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl border text-left ${
                            active
                              ? "bg-white/10 border-white/35 text-white"
                              : "bg-[#0D0D0D] border-white/[0.06] text-[#929292]"
                          }`}
                        >
                          <input type="checkbox" checked={active} readOnly className="accent-white" />
                          <span className="text-[13px] font-semibold text-white">
                            {acc.displayName}
                          </span>
                          <span className="text-[12px]">@{acc.username}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-white/[0.06] flex justify-end gap-2">
              <button onClick={() => setModalOpen(false)} className="sync-btn-secondary px-4 py-2 text-[13px]">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={!name.trim()}
                className="sync-btn-primary px-5 py-2 text-[13px]"
              >
                {editing ? "Save Group" : "Create Group"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
