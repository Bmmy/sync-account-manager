import React, { useState } from "react";
import { motion } from "framer-motion";
import { X, ShieldCheck, Eye, EyeOff, Loader2, Star, Crown } from "lucide-react";
import { api } from "../api";
import type { Account, AccountTag } from "../types";

interface EditAccountModalProps {
  account: Account;
  tags: AccountTag[];
  onSaved: () => void;
  onClose: () => void;
  notify: (type: "info" | "success" | "warning" | "error", msg: string) => void;
}

export const EditAccountModal: React.FC<EditAccountModalProps> = ({
  account,
  tags,
  onSaved,
  onClose,
  notify,
}) => {
  const [displayName, setDisplayName] = useState(account.displayName);
  const [selectedTags, setSelectedTags] = useState<string[]>(account.tags);
  const [isFavorite, setIsFavorite] = useState(account.isFavorite);
  const [isMain, setIsMain] = useState(account.isMain);
  const [notes, setNotes] = useState(account.notes);
  const [defaultPlaceId, setDefaultPlaceId] = useState(account.defaultPlaceId ?? "");

  const [secureNoteInput, setSecureNoteInput] = useState("");
  const [updateSecret, setUpdateSecret] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [clearCookie, setClearCookie] = useState(false);

  const [priority, setPriority] = useState(account.resourcePrefs.priority || "normal");
  const [memBudget, setMemBudget] = useState(
    account.resourcePrefs.memoryBudgetMb?.toString() ?? ""
  );
  const [cpuTarget, setCpuTarget] = useState(
    account.resourcePrefs.preferredCpuPercent?.toString() ?? ""
  );
  const [alertsEnabled, setAlertsEnabled] = useState(
    account.resourcePrefs.alertsEnabled
  );
  const [saving, setSaving] = useState(false);

  const handleReveal = async () => {
    try {
      const val = await api.revealSecureNote(account.id);
      setRevealedSecret(val ?? "(No protected note saved)");
      setShowSecret(true);
    } catch (err) {
      notify("error", String(err));
    }
  };

  const toggleTag = (id: string) => {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateAccount({
        id: account.id,
        displayName: displayName.trim() || account.username,
        tags: selectedTags,
        isFavorite,
        isMain,
        notes,
        defaultPlaceId: defaultPlaceId.trim() || undefined,
        secureNote: updateSecret ? secureNoteInput : undefined,
        authCookie: clearCookie ? "" : undefined,
        resourcePrefs: {
          preferredCpuPercent: cpuTarget.trim() ? Number(cpuTarget) : null,
          memoryBudgetMb: memBudget.trim() ? Number(memBudget) : null,
          alertsEnabled,
          priority,
        },
      });
      notify("success", `Updated @${account.username}.`);
      onSaved();
      onClose();
    } catch (err) {
      notify("error", String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-xl bg-[#101010] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold text-white">
              Edit @{account.username}
            </h2>
            <p className="text-[12px] text-[#929292] font-mono">
              User ID: {account.userId ?? "Unlinked"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-[#929292] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
                Display Name
              </label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="sync-input w-full px-3.5 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
                Default Place ID
              </label>
              <input
                value={defaultPlaceId}
                onChange={(e) => setDefaultPlaceId(e.target.value)}
                placeholder="Optional"
                className="sync-input w-full px-3.5 py-2 text-[13px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setIsFavorite((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border flex items-center gap-2 ${
                isFavorite
                  ? "bg-amber-400/15 border-amber-400/45 text-amber-300"
                  : "bg-[#0D0D0D] border-white/[0.08] text-[#929292]"
              }`}
            >
              <Star className="w-3.5 h-3.5" fill={isFavorite ? "currentColor" : "none"} />
              Favourite
            </button>
            <button
              type="button"
              onClick={() => setIsMain((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-[12.5px] font-semibold border flex items-center gap-2 ${
                isMain
                  ? "bg-white/[0.12] border-white/35 text-white"
                  : "bg-[#0D0D0D] border-white/[0.08] text-[#929292]"
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              Main Account
            </button>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
              Tags
            </label>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => {
                const active = selectedTags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border ${
                      active
                        ? "bg-white/15 border-white text-white"
                        : "bg-[#0D0D0D] border-white/[0.08] text-[#929292]"
                    }`}
                  >
                    {tag.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#929292] mb-1.5">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="sync-input w-full px-3.5 py-2 text-[13px] resize-none"
            />
          </div>

          {/* Resource Preferences */}
          <div className="p-4 rounded-xl bg-[#0D0D0D] border border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-bold text-white">
                Resource Preferences
              </span>
              <label className="flex items-center gap-2 text-[12px] text-[#929292] cursor-pointer">
                <input
                  type="checkbox"
                  checked={alertsEnabled}
                  onChange={(e) => setAlertsEnabled(e.target.checked)}
                  className="accent-white"
                />
                Enable alerts
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#929292] mb-1">
                  Process Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="sync-input w-full px-2.5 py-2 text-[12.5px]"
                >
                  <option value="below_normal">Below Normal</option>
                  <option value="normal">Normal</option>
                  <option value="above_normal">Above Normal</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#929292] mb-1">
                  RAM Budget Alert (MB)
                </label>
                <input
                  type="number"
                  value={memBudget}
                  onChange={(e) => setMemBudget(e.target.value)}
                  placeholder="2048"
                  className="sync-input w-full px-2.5 py-2 text-[12.5px]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#929292] mb-1">
                  CPU Target Alert (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={cpuTarget}
                  onChange={(e) => setCpuTarget(e.target.value)}
                  placeholder="Optional"
                  className="sync-input w-full px-2.5 py-2 text-[12.5px]"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#737373]">
              Windows process priority is applied directly via SetPriorityClass. CPU% and RAM
              thresholds trigger live monitoring warnings rather than hard process throttling.
            </p>
          </div>

          {/* DPAPI Auth Session Status */}
          {account.hasAuthCookie && (
            <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[12.5px] text-white">
                <ShieldCheck className="w-4 h-4 text-white" />
                <span>Authenticated session stored (DPAPI)</span>
              </div>
              <label className="flex items-center gap-1.5 text-[11.5px] text-red-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearCookie}
                  onChange={(e) => setClearCookie(e.target.checked)}
                  className="accent-red-500"
                />
                Remove session
              </label>
            </div>
          )}

          {/* DPAPI Vault Note */}
          <div className="p-4 rounded-xl bg-[#0D0D0D] border border-white/15 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-white">
                <ShieldCheck className="w-4 h-4" />
                Windows DPAPI Vault Note
              </span>
              {account.hasSecureNote && (
                <button
                  type="button"
                  onClick={() => (showSecret ? setShowSecret(false) : handleReveal())}
                  className="inline-flex items-center gap-1 text-[11.5px] text-white hover:text-white"
                >
                  {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showSecret ? "Hide" : "Reveal"}
                </button>
              )}
            </div>
            {showSecret && revealedSecret !== null && (
              <div className="p-2.5 rounded-lg bg-[#050505] border border-white/[0.08] font-mono text-[12px] text-white break-all">
                {revealedSecret}
              </div>
            )}
            <label className="flex items-center gap-2 text-[12px] text-[#929292] cursor-pointer">
              <input
                type="checkbox"
                checked={updateSecret}
                onChange={(e) => setUpdateSecret(e.target.checked)}
                className="accent-white"
              />
              Replace or clear encrypted vault note
            </label>
            {updateSecret && (
              <input
                type="password"
                value={secureNoteInput}
                onChange={(e) => setSecureNoteInput(e.target.value)}
                placeholder="Enter new note (leave blank to delete)"
                className="sync-input w-full px-3 py-2 text-[13px]"
              />
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-white/[0.06] flex items-center justify-end gap-2.5">
          <button onClick={onClose} className="sync-btn-secondary px-4 py-2 text-[13px]">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="sync-btn-primary px-5 py-2 text-[13px] flex items-center gap-2"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Changes
          </button>
        </div>
      </motion.div>
    </div>
  );
};
