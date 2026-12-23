import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  KeyRound,
  User,
  Search,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { api } from "../api";
import type { AccountTag, RobloxPublicProfile } from "../types";

interface AddAccountModalProps {
  tags: AccountTag[];
  onAdded: () => void;
  onClose: () => void;
  notify: (type: "info" | "success" | "warning" | "error", msg: string) => void;
}

type AuthTab = "cookie" | "credentials" | "lookup";

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  tags,
  onAdded,
  onClose,
  notify,
}) => {
  const [tab, setTab] = useState<AuthTab>("cookie");

  // Shared result
  const [profile, setProfile] = useState<RobloxPublicProfile | null>(null);
  const [validatedCookie, setValidatedCookie] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Cookie tab
  const [cookieInput, setCookieInput] = useState("");
  const [showCookie, setShowCookie] = useState(false);

  // Username & Password tab
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Lookup tab
  const [lookupQuery, setLookupQuery] = useState("");

  // Optional metadata
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [defaultPlaceId, setDefaultPlaceId] = useState("");
  const [isFavorite, setIsFavorite] = useState(false);
  const [isMain, setIsMain] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetAuth = () => {
    setProfile(null);
    setValidatedCookie(null);
    setAuthError(null);
  };

  const handleCookieAuth = async () => {
    const clean = cookieInput.trim();
    if (!clean) {
      setAuthError("Enter your .ROBLOSECURITY cookie.");
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await api.validateRobloxCookie(clean);
      setProfile(res);
      setValidatedCookie(clean);
      setCookieInput(""); // Immediately clear raw cookie from visible input
    } catch (err) {
      setProfile(null);
      setValidatedCookie(null);
      setAuthError(String(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCredentialSignIn = async () => {
    const user = username.trim();
    if (!user) {
      setAuthError("Enter your Roblox username.");
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      // Never transmit or store password ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â open official Roblox sign-in for interactive auth
      await api.openRobloxLoginPage();
      setPassword("");
      const res = await api.lookupRobloxProfile(user);
      setProfile(res);
      setValidatedCookie(null);
      notify(
        "info",
        "Opened official Roblox login. Complete sign-in there; your password was not stored."
      );
    } catch (err) {
      setAuthError(String(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePublicLookup = async () => {
    const q = lookupQuery.trim();
    if (!q) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await api.lookupRobloxProfile(q);
      setProfile(res);
      setValidatedCookie(null);
    } catch (err) {
      setProfile(null);
      setAuthError(String(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const toggleTag = (id: string) => {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    if (!profile) {
      setAuthError("Authenticate or look up an account first.");
      return;
    }
    setSaving(true);
    try {
      await api.addAccount({
        username: profile.username,
        displayName: profile.displayName,
        userId: profile.userId,
        avatarUrl: profile.avatarUrl ?? undefined,
        description: profile.description ?? undefined,
        tags: selectedTags,
        isFavorite,
        isMain,
        notes: "",
        defaultPlaceId: defaultPlaceId.trim() || undefined,
        authCookie: validatedCookie ?? undefined,
      });
      notify(
        "success",
        validatedCookie
          ? `Authenticated & saved @${profile.username} in DPAPI vault.`
          : `Saved @${profile.username} to $ync.`
      );
      setValidatedCookie(null);
      onAdded();
      onClose();
    } catch (err) {
      setAuthError(String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-[490px] bg-[#101010] border border-white/[0.08] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-white">Add Account</h2>
            <p className="text-[12px] text-[#737373] mt-0.5">
              Authenticate with Roblox or import a session token
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#737373] hover:text-white hover:bg-white/[0.05] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Tab Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0A0A0A] border border-white/[0.06]">
            <button
              onClick={() => {
                setTab("cookie");
                resetAuth();
              }}
              className={`py-1.5 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                tab === "cookie"
                  ? "bg-white/[0.09] text-white"
                  : "text-[#737373] hover:text-white"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Cookie
            </button>
            <button
              onClick={() => {
                setTab("credentials");
                resetAuth();
              }}
              className={`py-1.5 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                tab === "credentials"
                  ? "bg-white/[0.09] text-white"
                  : "text-[#737373] hover:text-white"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Login
            </button>
            <button
              onClick={() => {
                setTab("lookup");
                resetAuth();
              }}
              className={`py-1.5 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                tab === "lookup"
                  ? "bg-white/[0.09] text-white"
                  : "text-[#737373] hover:text-white"
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              Lookup
            </button>
          </div>

          {/* Method: Cookie / Token Import */}
          {tab === "cookie" && (
            <div className="space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[#C4C4D0] mb-1.5">
                  Roblox Authentication Cookie (.ROBLOSECURITY)
                </label>
                <div className="relative">
                  <input
                    type={showCookie ? "text" : "password"}
                    value={cookieInput}
                    onChange={(e) => setCookieInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleCookieAuth()}
                    placeholder="_|WARNING:-DO-NOT-SHARE-THIS..."
                    autoComplete="off"
                    spellCheck={false}
                    className="sync-input w-full pl-3.5 pr-10 py-2.5 text-[13px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCookie((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#707070] hover:text-white"
                    title={showCookie ? "Hide token" : "Show token"}
                  >
                    {showCookie ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                onClick={handleCookieAuth}
                disabled={authLoading || !cookieInput.trim()}
                className="sync-btn-primary w-full py-2.5 text-[13px] flex items-center justify-center gap-2"
              >
                {authLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Authenticating...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Validate & Authenticate
                  </>
                )}
              </button>

              <p className="text-[11.5px] text-[#707070] leading-relaxed">
                Validated directly against Roblox and encrypted locally with Windows DPAPI.
                Never logged, displayed again, or saved in plaintext.
              </p>
            </div>
          )}

          {/* Method: Username & Password */}
          {tab === "credentials" && (
            <div className="space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[#C4C4D0] mb-1.5">
                  Roblox Username
                </label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className="sync-input w-full px-3.5 py-2.5 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#C4C4D0] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleCredentialSignIn()}
                    placeholder="Enter password"
                    autoComplete="off"
                    className="sync-input w-full pl-3.5 pr-10 py-2.5 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#707070] hover:text-white"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                onClick={handleCredentialSignIn}
                disabled={authLoading || !username.trim()}
                className="sync-btn-primary w-full py-2.5 text-[13px] flex items-center justify-center gap-2"
              >
                {authLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-4 h-4" />
                    Sign In with Roblox
                  </>
                )}
              </button>

              <p className="text-[11.5px] text-[#707070] leading-relaxed">
                Roblox requires interactive verification (2FA / challenge) for password logins.
                Clicking Sign In opens the official Roblox login page ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â your password is never
                transmitted or stored by $ync.
              </p>
            </div>
          )}

          {/* Method: Public Lookup */}
          {tab === "lookup" && (
            <div className="space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[#C4C4D0] mb-1.5">
                  Username or User ID
                </label>
                <div className="flex gap-2">
                  <input
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handlePublicLookup()}
                    placeholder="e.g. Builderman or 156"
                    className="sync-input flex-1 px-3.5 py-2.5 text-[13px]"
                  />
                  <button
                    onClick={handlePublicLookup}
                    disabled={authLoading || !lookupQuery.trim()}
                    className="sync-btn-secondary px-4 py-2.5 text-[13px] flex items-center gap-1.5"
                  >
                    {authLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    Find
                  </button>
                </div>
              </div>
              <p className="text-[11.5px] text-[#707070]">
                Adds a public profile entry without storing session credentials.
              </p>
            </div>
          )}

          {/* Error Banner */}
          {authError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/25 flex items-start gap-2.5 text-[12px] text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {/* Authenticated / Found Profile Card */}
          {profile && (
            <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-white/[0.08] space-y-3">
              <div className="flex items-center gap-3">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.username}
                    className="w-12 h-12 rounded-lg object-cover border border-white/[0.08]"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-white/[0.06] flex items-center justify-center font-semibold text-white">
                    {profile.username.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-semibold text-white truncate">
                      {profile.displayName}
                    </span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </div>
                  <div className="text-[12px] text-[#929292] truncate">
                    @{profile.username} Ãƒâ€šÃ‚Â· ID {profile.userId}
                  </div>
                  {validatedCookie && (
                    <div className="text-[11px] font-medium text-white mt-0.5">
                      Session verified ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â will encrypt via DPAPI
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.05]">
                <label className="flex items-center gap-1.5 text-[12px] text-[#C4C4D0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFavorite}
                    onChange={(e) => setIsFavorite(e.target.checked)}
                    className="accent-white"
                  />
                  Favourite
                </label>
                <label className="flex items-center gap-1.5 text-[12px] text-[#C4C4D0] cursor-pointer ml-2">
                  <input
                    type="checkbox"
                    checked={isMain}
                    onChange={(e) => setIsMain(e.target.checked)}
                    className="accent-white"
                  />
                  Set as Main
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#929292] mb-1">
                  Default Place ID (needed for isolated multi-account launch)
                </label>
                <input
                  value={defaultPlaceId}
                  onChange={(e) => setDefaultPlaceId(e.target.value.replace(/\D/g, ""))}
                  placeholder="e.g. 2753915549"
                  className="sync-input w-full px-3 py-1.5 text-[12.5px] font-mono"
                />
              </div>

              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => {
                    const active = selectedTags.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.id)}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                          active
                            ? "bg-white/[0.12] border-white/40 text-white"
                            : "bg-white/[0.03] border-white/[0.06] text-[#929292] hover:text-white"
                        }`}
                      >
                        {tag.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/[0.06] flex items-center justify-end gap-2">
          <button onClick={onClose} className="sync-btn-secondary px-4 py-2 text-[12.5px]">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!profile || saving}
            className="sync-btn-primary px-4 py-2 text-[12.5px] flex items-center gap-2"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Account
          </button>
        </div>
      </motion.div>
    </div>
  );
};
