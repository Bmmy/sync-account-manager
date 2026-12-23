import React, { useState } from "react";
import {
  Play,
  Square,
  Plus,
  Trash2,
  ShieldAlert,
  Gamepad2,
  Save,
} from "lucide-react";
import type {
  InputExecutionStatus,
  InputPreset,
  InputStep,
  RobloxInstanceInfo,
} from "../types";

interface InputControlPageProps {
  instances: RobloxInstanceInfo[];
  presets: InputPreset[];
  status: InputExecutionStatus;
  onExecute: (targetPids: number[], steps: InputStep[], reps: number) => void;
  onStop: () => void;
  onSavePreset: (preset: InputPreset) => void;
  onDeletePreset: (presetId: string) => void;
}

const AVAILABLE_KEYS = ["W", "A", "S", "D", "Space", "Shift", "E", "Q", "R", "F", "1", "2", "3"];

export const InputControlPage: React.FC<InputControlPageProps> = ({
  instances,
  presets,
  status,
  onExecute,
  onStop,
  onSavePreset,
  onDeletePreset,
}) => {
  const [selectedPids, setSelectedPids] = useState<number[]>([]);
  const [steps, setSteps] = useState<InputStep[]>([
    { key: "W", durationMs: 850, delayAfterMs: 150 },
  ]);
  const [repetitions, setRepetitions] = useState(1);
  const [presetName, setPresetName] = useState("");

  const togglePid = (pid: number) => {
    setSelectedPids((prev) =>
      prev.includes(pid) ? prev.filter((p) => p !== pid) : [...prev, pid]
    );
  };

  const selectAll = () => {
    if (selectedPids.length === instances.length) {
      setSelectedPids([]);
    } else {
      setSelectedPids(instances.map((i) => i.pid));
    }
  };

  const applyPreset = (p: InputPreset) => {
    setSteps(p.steps.map((s) => ({ ...s })));
  };

  const addStep = () => {
    setSteps((prev) => [...prev, { key: "W", durationMs: 500, delayAfterMs: 150 }]);
  };

  const updateStep = (idx: number, patch: Partial<InputStep>) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeStep = (idx: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== idx));
  };

  const validTargets = selectedPids.filter((pid) =>
    instances.some((i) => i.pid === pid)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-white tracking-tight">
            Input Control
          </h1>
          <p className="text-[13.5px] text-[#929292] mt-0.5">
            Send explicit, user-initiated keyboard actions sequentially to selected Roblox windows.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {status.isRunning ? (
            <button
              onClick={onStop}
              className="px-5 py-2.5 rounded-[10px] text-[13.5px] font-bold bg-red-600 hover:bg-red-500 text-white flex items-center gap-2 shadow-lg transition-colors"
            >
              <Square className="w-4 h-4 fill-current" />
              STOP NOW
            </button>
          ) : (
            <button
              onClick={() => onExecute(validTargets, steps, repetitions)}
              disabled={validTargets.length === 0 || steps.length === 0}
              className="sync-btn-primary px-5 py-2.5 text-[13.5px] flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              Execute ({validTargets.length})
            </button>
          )}
        </div>
      </div>

      {/* Live Execution Status Banner */}
      <div
        className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
          status.isRunning
            ? "bg-white/10 border-white/35"
            : "bg-[#0D0D0D] border-white/[0.06]"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              status.isRunning ? "bg-[#A855F7] animate-ping" : "bg-[#525263]"
            }`}
          />
          <div>
            <div className="text-[13.5px] font-bold text-white">
              {status.isRunning ? "Executing Sequence" : "Idle Ã¢â‚¬â€ Awaiting User Action"}
            </div>
            <div className="text-[12px] text-[#C4C4D0]">{status.message}</div>
          </div>
        </div>
        {status.isRunning && (
          <div className="text-[12px] font-mono text-white">
            Step {status.currentStep}/{status.totalSteps} &middot; Rep {status.currentRep}/
            {status.totalReps}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Target Instances */}
        <div className="sync-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-white">Target Instances</h2>
            {instances.length > 0 && (
              <button
                onClick={selectAll}
                className="text-[12px] font-semibold text-white hover:text-white"
              >
                {selectedPids.length === instances.length ? "Deselect All" : "Select All"}
              </button>
            )}
          </div>

          {instances.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[#929292]">
              No running Roblox instances found. Launch at least one account first.
            </div>
          ) : (
            <div className="space-y-2">
              {instances.map((inst) => {
                const checked = selectedPids.includes(inst.pid);
                return (
                  <button
                    key={inst.pid}
                    onClick={() => togglePid(inst.pid)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                      checked
                        ? "bg-white/10 border-white/40"
                        : "bg-[#0D0D0D] border-white/[0.06] hover:border-white/20"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      className="accent-white"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-white truncate">
                        {inst.accountDisplayName ?? inst.accountUsername ?? `Roblox PID ${inst.pid}`}
                      </div>
                      <div className="text-[11px] font-mono text-[#929292]">
                        PID {inst.pid} &middot; {inst.windowStatus}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Presets & Sequence Builder */}
        <div className="lg:col-span-2 sync-card p-5 space-y-5">
          {/* Presets */}
          <div>
            <h2 className="text-[15px] font-bold text-white flex items-center gap-2 mb-3">
              <Gamepad2 className="w-4 h-4 text-white" />
              Quick Presets
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {presets.map((p) => (
                <div
                  key={p.id}
                  className="relative group rounded-xl bg-[#0D0D0D] border border-white/[0.07] hover:border-white/30 p-3 transition-all"
                >
                  <button
                    onClick={() => applyPreset(p)}
                    className="w-full text-left"
                  >
                    <div className="text-[12.5px] font-bold text-white truncate">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-[#929292] mt-0.5 truncate">
                      {p.steps.map((s) => s.key).join(" Ã¢â€ â€™ ")}
                    </div>
                  </button>
                  {!p.isBuiltin && (
                    <button
                      onClick={() => onDeletePreset(p.id)}
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-[#929292] hover:text-red-400 transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Step Editor */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[13.5px] font-bold text-white">Action Sequence</h3>
              <div className="flex items-center gap-3">
                <label className="text-[12px] text-[#929292] flex items-center gap-2">
                  Repetitions:
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={repetitions}
                    onChange={(e) =>
                      setRepetitions(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                    }
                    className="sync-input w-16 px-2 py-1 text-[12.5px] text-center"
                  />
                </label>
                <button
                  onClick={addStep}
                  className="sync-btn-secondary px-3 py-1.5 text-[12px] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Step
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {steps.map((step, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#0D0D0D] border border-white/[0.06]"
                >
                  <span className="text-[11.5px] font-mono text-[#737373] w-6">
                    #{idx + 1}
                  </span>
                  <select
                    value={step.key}
                    onChange={(e) => updateStep(idx, { key: e.target.value })}
                    className="sync-input px-3 py-1.5 text-[12.5px] font-semibold"
                  >
                    {AVAILABLE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                  <label className="text-[12px] text-[#929292] flex items-center gap-1.5">
                    Hold (ms)
                    <input
                      type="number"
                      min={40}
                      max={10000}
                      value={step.durationMs}
                      onChange={(e) =>
                        updateStep(idx, { durationMs: Number(e.target.value) || 100 })
                      }
                      className="sync-input w-20 px-2 py-1 text-[12.5px]"
                    />
                  </label>
                  <label className="text-[12px] text-[#929292] flex items-center gap-1.5">
                    Pause (ms)
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={step.delayAfterMs}
                      onChange={(e) =>
                        updateStep(idx, { delayAfterMs: Number(e.target.value) || 0 })
                      }
                      className="sync-input w-20 px-2 py-1 text-[12.5px]"
                    />
                  </label>
                  <button
                    onClick={() => removeStep(idx)}
                    disabled={steps.length <= 1}
                    className="ml-auto p-1.5 rounded-lg text-[#929292] hover:text-red-400 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Save Preset */}
          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2.5">
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save current sequence as preset..."
              className="sync-input flex-1 min-w-[200px] px-3.5 py-2 text-[12.5px]"
            />
            <button
              onClick={() => {
                if (!presetName.trim()) return;
                onSavePreset({
                  id: "",
                  name: presetName.trim(),
                  description: `${steps.length} step custom sequence`,
                  steps,
                  isBuiltin: false,
                });
                setPresetName("");
              }}
              disabled={!presetName.trim() || steps.length === 0}
              className="sync-btn-secondary px-4 py-2 text-[12.5px] flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              Save Preset
            </button>
          </div>
        </div>
      </div>

      {/* Responsible use notice */}
      <div className="p-4 rounded-xl bg-[#0D0D0D] border border-white/[0.06] flex items-start gap-3 text-[12px] text-[#929292] leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-white shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-white">User-Initiated Input Only:</span>{" "}
          $ync sends standard Windows keyboard scan codes via <code className="text-white">SendInput</code>{" "}
          only after you click Execute, focuses each selected window visibly, supports immediate
          Stop, and enforces a finite repetition limit. No hidden background loops or anti-cheat
          bypasses are used. Always follow Roblox and individual experience rules.
        </div>
      </div>
    </div>
  );
};
