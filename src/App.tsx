import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { LoadingScreen } from "./components/LoadingScreen";
import { Snowfall } from "./components/Snowfall";
import { ToastContainer } from "./components/ToastContainer";
import { AddAccountModal } from "./components/AddAccountModal";
import { EditAccountModal } from "./components/EditAccountModal";
import { ConfirmModal } from "./components/ConfirmModal";
import { OverviewPage } from "./pages/OverviewPage";
import { AccountsPage } from "./pages/AccountsPage";
import { MultiInstancePage } from "./pages/MultiInstancePage";
import { GroupsPage } from "./pages/GroupsPage";
import { ProcessMonitorPage } from "./pages/ProcessMonitorPage";
import { InputControlPage } from "./pages/InputControlPage";
import { ActivityHistoryPage } from "./pages/ActivityHistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import type {
  Account,
  AppSettings,
  DashboardStats,
  HotkeyBinding,
  InputExecutionStatus,
  InputPreset,
  InputStep,
  PageId,
  PersistedData,
  RobloxInstanceInfo,
  ToastItem,
} from "./types";

const IDLE_INPUT_STATUS: InputExecutionStatus = {
  isRunning: false,
  currentAccount: null,
  currentPid: null,
  currentStep: 0,
  totalSteps: 0,
  currentRep: 0,
  totalReps: 0,
  message: "Ready",
  targetCount: 0,
};

export function App() {
  const [data, setData] = useState<PersistedData | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [instances, setInstances] = useState<RobloxInstanceInfo[]>([]);
  const [inputStatus, setInputStatus] = useState<InputExecutionStatus>(IDLE_INPUT_STATUS);
  const [activePage, setActivePage] = useState<PageId>("overview");
  const [showSplash, setShowSplash] = useState(true);
  const [backendReady, setBackendReady] = useState(false);
  const [windowsUsername, setWindowsUsername] = useState("User");

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (type: "info" | "success" | "warning" | "error", message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const [nextData, nextStats, nextInstances] = await Promise.all([
        api.getAppState(),
        api.getDashboardStats(),
        api.getRunningInstances(),
      ]);
      setData(nextData);
      setStats(nextStats);
      setInstances(nextInstances);
      return nextData;
    } catch (err) {
      console.error("Failed to refresh SYNC state:", err);
      return null;
    }
  }, []);

  // Initial load
  useEffect(() => {
    api.getWindowsUsername().then(setWindowsUsername).catch(() => {});
    refreshState().then((loaded) => {
      if (loaded && !loaded.settings.showLoadingScreen) {
        setShowSplash(false);
      }
      setBackendReady(true);
    });
  }, [refreshState]);

  // Listen to backend toast events (e.g., from global hotkeys)
  useEffect(() => {
    const unlisten = listen<{ type: ToastItem["type"]; message: string }>(
      "sync-toast",
      (event) => {
        notify(event.payload.type, event.payload.message);
      }
    );
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [notify]);

  // Live polling for processes & dashboard stats
  const refreshMs = data?.settings.monitorRefreshMs ?? 1500;
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const [nextInst, nextStats, nextInput] = await Promise.all([
          api.getRunningInstances(),
          api.getDashboardStats(),
          api.getInputStatus(),
        ]);
        setInstances(nextInst);
        setStats(nextStats);
        setInputStatus(nextInput);

        // Keep account running badges fresh
        setData((prev) => {
          if (!prev) return prev;
          const byAcc = new Map<string, number>();
          for (const i of nextInst) {
            if (i.accountId) byAcc.set(i.accountId, i.pid);
          }
          const updated = prev.accounts.map((a) => {
            const pid = byAcc.get(a.id) ?? null;
            return a.isRunning === (pid !== null) && a.activePid === pid
              ? a
              : { ...a, isRunning: pid !== null, activePid: pid };
          });
          return { ...prev, accounts: updated };
        });
      } catch {
        // Ignore transient poll errors
      }
    }, Math.max(800, refreshMs));
    return () => clearInterval(timer);
  }, [refreshMs]);

  const handleLaunchAccount = async (acc: Account) => {
    try {
      const pid = await api.launchAccount(acc.id);
      notify(
        "success",
        pid
          ? `Launched @${acc.username} (PID ${pid}).`
          : `Sent launch request for @${acc.username}.`
      );
      await refreshState();
    } catch (err) {
      notify("error", String(err));
    }
  };

  const handleLaunchMultiple = async (accountIds: string[]) => {
    if (accountIds.length === 0) return;
    notify("info", `Launching ${accountIds.length} account(s)...`);
    try {
      const res = await api.launchMultipleAccounts(accountIds);
      const ok = res.filter((r) => r.includes(":ok:")).length;
      const fail = res.length - ok;
      notify(
        fail > 0 ? "warning" : "success",
        `Launched ${ok}/${res.length} account(s)${fail > 0 ? ` (${fail} failed)` : ""}.`
      );
      await refreshState();
    } catch (err) {
      notify("error", String(err));
    }
  };

  const handleFocusInstance = async (pid: number) => {
    try {
      await api.focusInstance(pid);
    } catch (err) {
      notify("warning", String(err));
    }
  };

  const handleCloseInstance = async (pid: number) => {
    try {
      await api.closeInstance(pid);
      notify("info", `Close request sent to PID ${pid}.`);
      setTimeout(refreshState, 500);
    } catch (err) {
      notify("warning", String(err));
    }
  };

  const handleForceCloseInstance = (pid: number) => {
    setConfirmState({
      title: `Force Close PID ${pid}?`,
      description:
        "This immediately terminates the Roblox process. Use graceful close when possible.",
      confirmLabel: "Force Close",
      danger: true,
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api.forceCloseInstance(pid);
          notify("warning", `Terminated PID ${pid}.`);
          await refreshState();
        } catch (err) {
          notify("error", String(err));
        }
      },
    });
  };

  const handleCloseAll = () => {
    setConfirmState({
      title: `Close all ${instances.length} Roblox instance(s)?`,
      description:
        "$ync will send a graceful close request to every detected Roblox window.",
      confirmLabel: "Close All",
      danger: true,
      onConfirm: async () => {
        setConfirmState(null);
        try {
          const count = await api.closeAllInstances();
          notify("info", `Sent close request to ${count} instance(s).`);
          setTimeout(refreshState, 700);
        } catch (err) {
          notify("error", String(err));
        }
      },
    });
  };

  const handleDeleteAccount = (acc: Account) => {
    setConfirmState({
      title: `Remove @${acc.username}?`,
      description:
        "This deletes the account metadata and clears any DPAPI-protected vault note for this account.",
      confirmLabel: "Remove Account",
      danger: true,
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api.deleteAccount(acc.id);
          notify("warning", `Removed @${acc.username}.`);
          await refreshState();
        } catch (err) {
          notify("error", String(err));
        }
      },
    });
  };

  const handleUpdateSettings = async (nextSettings: AppSettings) => {
    try {
      const saved = await api.updateSettings(nextSettings);
      setData((prev) => (prev ? { ...prev, settings: saved } : prev));
    } catch (err) {
      notify("error", String(err));
    }
  };

  const handleSaveHotkey = async (hk: HotkeyBinding) => {
    try {
      const updated = await api.saveHotkey(hk);
      setData((prev) => (prev ? { ...prev, hotkeys: updated } : prev));
    } catch (err) {
      notify("error", String(err));
    }
  };

  const handleExecuteInput = async (
    targetPids: number[],
    steps: InputStep[],
    reps: number
  ) => {
    try {
      await api.executeInputSequence(targetPids, steps, reps);
      const st = await api.getInputStatus();
      setInputStatus(st);
      notify("info", "User-initiated input sequence started.");
    } catch (err) {
      notify("error", String(err));
    }
  };

  const handleStopInput = async () => {
    await api.stopInputSequence();
    const st = await api.getInputStatus();
    setInputStatus(st);
    notify("warning", "Stop signal sent to Input Control.");
  };

  const animEnabled = data?.settings.animationsEnabled ?? true;

  return (
    <div className="h-screen w-screen bg-[#050505] text-white flex flex-col overflow-hidden relative">
      {/* Subtle optional winter snowfall behind all UI */}
      <Snowfall enabled={data?.settings.snowfallEnabled ?? true} />

      {/* Custom Loading Screen */}
      <AnimatePresence>
        {showSplash && (
          <LoadingScreen
            ready={backendReady}
            onComplete={handleSplashComplete}
          />
        )}
      </AnimatePresence>

      {/* Custom Title Bar */}
      <TitleBar runningCount={instances.length} />

      {/* Main Shell */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative z-10">
        <Sidebar
          activePage={activePage}
          onSelectPage={setActivePage}
          accountCount={data?.accounts.length ?? 0}
          runningCount={instances.length}
          windowsUsername={windowsUsername}
          avatarUrl={
            (data?.accounts.find((a) => a.isMain) ?? data?.accounts[0])?.avatarUrl ?? null
          }
        />

        <main className="flex-1 min-w-0 overflow-y-auto bg-transparent px-7 py-6">
          <div className="max-w-[1280px] mx-auto pb-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activePage}
                initial={animEnabled ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={animEnabled ? { opacity: 0, y: -6 } : undefined}
                transition={{ duration: animEnabled ? 0.16 : 0 }}
              >
                {activePage === "overview" && (
                  <OverviewPage
                    windowsUsername={windowsUsername}
                    stats={stats}
                    accounts={data?.accounts ?? []}
                    instances={instances}
                    onNavigate={setActivePage}
                    onAddAccount={() => setShowAddModal(true)}
                    onLaunchAccount={handleLaunchAccount}
                    onLaunchFavorites={() => {
                      const favIds = (data?.accounts ?? [])
                        .filter((a) => a.isFavorite)
                        .map((a) => a.id);
                      handleLaunchMultiple(favIds);
                    }}
                    onFocusInstance={handleFocusInstance}
                  />
                )}

                {activePage === "accounts" && data && (
                  <AccountsPage
                    accounts={data.accounts}
                    tags={data.tags}
                    groups={data.groups}
                    compact={data.settings.cardDensity === "compact"}
                    selectedAccountId={data.settings.selectedAccountId}
                    onSelectAccount={(id) =>
                      handleUpdateSettings({ ...data.settings, selectedAccountId: id })
                    }
                    onAddAccount={() => setShowAddModal(true)}
                    onLaunch={handleLaunchAccount}
                    onFocus={handleFocusInstance}
                    onClose={handleCloseInstance}
                    onToggleFavorite={async (acc) => {
                      await api.toggleFavorite(acc.id);
                      await refreshState();
                    }}
                    onSetMain={async (acc) => {
                      await api.setMainAccount(acc.id);
                      notify("success", `@${acc.username} is now your Main account.`);
                      await refreshState();
                    }}
                    onEdit={(acc) => setEditingAccount(acc)}
                    onRefresh={async (acc) => {
                      try {
                        await api.refreshAccount(acc.id);
                        notify("success", `Refreshed profile for @${acc.username}.`);
                        await refreshState();
                      } catch (err) {
                        notify("error", String(err));
                      }
                    }}
                    onDelete={handleDeleteAccount}
                    onReorderFavorites={async (ids) => {
                      await api.reorderFavorites(ids);
                      await refreshState();
                    }}
                    onCreateTag={async (name, color) => {
                      try {
                        await api.createTag(name, color);
                        await refreshState();
                      } catch (err) {
                        notify("error", String(err));
                      }
                    }}
                    onUpdateTag={async (id, name, color) => {
                      try {
                        await api.updateTag(id, name, color);
                        await refreshState();
                      } catch (err) {
                        notify("error", String(err));
                      }
                    }}
                    onDeleteTag={async (id) => {
                      await api.deleteTag(id);
                      await refreshState();
                    }}
                  />
                )}

                {activePage === "multi-instance" && data && (
                  <MultiInstancePage
                    accounts={data.accounts}
                    groups={data.groups}
                    instances={instances}
                    onRefresh={refreshState}
                    onLaunchMultiple={handleLaunchMultiple}
                    onFocusInstance={handleFocusInstance}
                    onCloseInstance={handleCloseInstance}
                    onForceCloseInstance={handleForceCloseInstance}
                    onCloseAll={handleCloseAll}
                    onAssignPid={async (pid, accId) => {
                      await api.assignPidToAccount(pid, accId);
                      notify("info", `Updated account link for PID ${pid}.`);
                      await refreshState();
                    }}
                  />
                )}

                {activePage === "groups" && data && (
                  <GroupsPage
                    accounts={data.accounts}
                    groups={data.groups}
                    onCreateGroup={async (n, d, c, ids) => {
                      try {
                        await api.createGroup(n, d, c, ids);
                        notify("success", `Created group '${n}'.`);
                        await refreshState();
                      } catch (err) {
                        notify("error", String(err));
                      }
                    }}
                    onUpdateGroup={async (id, n, d, c, ids, fav) => {
                      try {
                        await api.updateGroup(id, n, d, c, ids, fav);
                        await refreshState();
                      } catch (err) {
                        notify("error", String(err));
                      }
                    }}
                    onDeleteGroup={async (id) => {
                      await api.deleteGroup(id);
                      notify("warning", "Deleted group.");
                      await refreshState();
                    }}
                    onLaunchGroup={handleLaunchMultiple}
                    onCloseGroup={async (groupId) => {
                      const count = await api.closeGroup(groupId);
                      notify("info", `Sent close request to ${count} group instance(s).`);
                      setTimeout(refreshState, 600);
                    }}
                  />
                )}

                {activePage === "process-monitor" && (
                  <ProcessMonitorPage
                    instances={instances}
                    stats={stats}
                    refreshMs={refreshMs}
                    onRefresh={refreshState}
                    onFocusInstance={handleFocusInstance}
                    onSetPriority={async (pid, prio) => {
                      try {
                        await api.setInstancePriority(pid, prio);
                        notify("success", `Set PID ${pid} priority to ${prio.replace("_", " ")}.`);
                        await refreshState();
                      } catch (err) {
                        notify("error", String(err));
                      }
                    }}
                  />
                )}

                {activePage === "input-control" && data && (
                  <InputControlPage
                    instances={instances}
                    presets={data.presets}
                    status={inputStatus}
                    onExecute={handleExecuteInput}
                    onStop={handleStopInput}
                    onSavePreset={async (preset: InputPreset) => {
                      const updated = await api.saveInputPreset(preset);
                      setData((prev) => (prev ? { ...prev, presets: updated } : prev));
                      notify("success", `Saved preset '${preset.name}'.`);
                    }}
                    onDeletePreset={async (id) => {
                      const updated = await api.deleteInputPreset(id);
                      setData((prev) => (prev ? { ...prev, presets: updated } : prev));
                    }}
                  />
                )}

                {activePage === "activity" && data && (
                  <ActivityHistoryPage
                    activity={data.activity}
                    onClear={async () => {
                      await api.clearActivity();
                      await refreshState();
                      notify("info", "Activity history cleared.");
                    }}
                  />
                )}

                {activePage === "settings" && data && (
                  <SettingsPage
                    settings={data.settings}
                    hotkeys={data.hotkeys}
                    accounts={data.accounts}
                    onUpdateSettings={handleUpdateSettings}
                    onSaveHotkey={handleSaveHotkey}
                    onDeleteHotkey={async (id) => {
                      const updated = await api.deleteHotkey(id);
                      setData((prev) => (prev ? { ...prev, hotkeys: updated } : prev));
                    }}
                    onReloadHotkeys={async () => {
                      const updated = await api.reloadHotkeys();
                      setData((prev) => (prev ? { ...prev, hotkeys: updated } : prev));
                      notify("info", "Global hotkeys reloaded.");
                    }}
                    onResetSettings={async () => {
                      setConfirmState({
                        title: "Reset all settings?",
                        description:
                          "Restores default $ync preferences and hotkeys. Your saved accounts and groups will be kept.",
                        confirmLabel: "Reset Settings",
                        danger: true,
                        onConfirm: async () => {
                          setConfirmState(null);
                          await api.resetAllSettings();
                          await refreshState();
                          notify("warning", "Settings restored to defaults.");
                        },
                      });
                    }}
                    onImportedData={async () => {
                      await refreshState();
                    }}
                    notify={notify}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showAddModal && data && (
          <AddAccountModal
            tags={data.tags}
            onAdded={refreshState}
            onClose={() => setShowAddModal(false)}
            notify={notify}
          />
        )}
        {editingAccount && data && (
          <EditAccountModal
            account={editingAccount}
            tags={data.tags}
            onSaved={refreshState}
            onClose={() => setEditingAccount(null)}
            notify={notify}
          />
        )}
        {confirmState && (
          <ConfirmModal
            title={confirmState.title}
            description={confirmState.description}
            confirmLabel={confirmState.confirmLabel}
            danger={confirmState.danger}
            onConfirm={confirmState.onConfirm}
            onCancel={() => setConfirmState(null)}
          />
        )}
      </AnimatePresence>

      {/* Toasts */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
