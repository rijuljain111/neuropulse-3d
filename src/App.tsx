import { useState } from 'react';
import { CameraControlsBar } from './components/hud/CameraControlsBar';
import { RegionTooltip } from './components/hud/RegionTooltip';
import { SessionLoggerPanel } from './components/hud/SessionLoggerPanel';
import { SettingsModal } from './components/hud/SettingsModal';
import { TelemetryPanel } from './components/hud/TelemetryPanel';
import { BrainScene } from './components/scene/BrainScene';
import { useNeuroState } from './hooks/useNeuroState';

export function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const {
    sessions,
    inspectedSessions,
    habits,
    habitSummaries,
    habitPredictions,
    accuracyMetrics,
    goals,
    syncStatus,
    selectedSessionId,
    setSelectedSessionId,
    selectedRegionId,
    setSelectedRegionId,
    cameraPreset,
    cameraPresetTrigger,
    selectCameraPreset,
    autoRotate,
    setAutoRotate,
    geminiApiKey,
    saveGeminiApiKey,
    isClassifying,
    draftTaskName,
    setDraftTaskName,
    isFocusTimerRunning,
    elapsedSeconds,
    toggleFocusTimer,
    resetFocusTimer,
    regionStates,
    pathwayStates,
    telemetry,
    logActivity,
    deleteSession,
    addHabit,
    deleteHabit,
    addGoal,
    logGoalProgress,
    deleteGoal,
    clearSessions,
    restoreDemoSessions,
  } = useNeuroState();

  const scopeLabel =
    selectedSessionId === null
      ? sessions.length === 0
        ? 'Resting State'
        : 'Combined LTP'
      : (inspectedSessions[0]?.taskName ?? 'Session');

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060608] text-zinc-100">
      {/* Full-viewport Minimalistic 3D Brain Canvas */}
      <div
        className="absolute inset-0"
        data-testid="brain-canvas-container"
      >
        <BrainScene
          regionStates={regionStates}
          pathwayStates={pathwayStates}
          selectedRegionId={selectedRegionId}
          onSelectRegion={setSelectedRegionId}
          cameraPreset={cameraPreset}
          cameraPresetTrigger={cameraPresetTrigger}
          autoRotate={autoRotate}
          isFocusTimerRunning={isFocusTimerRunning}
        />
      </div>

      {/* Floating Dark-Glass HUD Overlay */}
      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
        <div className="flex min-h-0 flex-1 flex-col items-stretch gap-3 overflow-y-auto md:flex-row md:items-start md:justify-between md:overflow-visible neuro-scroll">
          <SessionLoggerPanel
            sessions={sessions}
            habits={habits}
            habitSummaries={habitSummaries}
            habitPredictions={habitPredictions}
            accuracy={accuracyMetrics}
            telemetry={telemetry}
            goals={goals}
            syncStatus={syncStatus}
            selectedSessionId={selectedSessionId}
            onSelectSession={setSelectedSessionId}
            draftTaskName={draftTaskName}
            onChangeDraftTaskName={setDraftTaskName}
            isFocusTimerRunning={isFocusTimerRunning}
            elapsedSeconds={elapsedSeconds}
            onToggleFocusTimer={toggleFocusTimer}
            onResetFocusTimer={resetFocusTimer}
            isClassifying={isClassifying}
            hasGeminiKey={geminiApiKey.trim().length > 0}
            onLogActivity={logActivity}
            onDeleteSession={deleteSession}
            onAddHabit={addHabit}
            onDeleteHabit={deleteHabit}
            onAddGoal={addGoal}
            onLogGoalProgress={logGoalProgress}
            onDeleteGoal={deleteGoal}
            onClearSessions={clearSessions}
            onRestoreDemo={restoreDemoSessions}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />

          <TelemetryPanel
            telemetry={telemetry}
            accuracy={accuracyMetrics}
            regionStates={regionStates}
            scopeLabel={scopeLabel}
          />
        </div>

        <div className="flex shrink-0 justify-center pt-2">
          <CameraControlsBar
            activePreset={cameraPreset}
            onSelectPreset={selectCameraPreset}
            autoRotate={autoRotate}
            onToggleAutoRotate={() => setAutoRotate((prev) => !prev)}
          />
        </div>
      </div>

      <RegionTooltip
        selectedRegionId={selectedRegionId}
        regionStates={regionStates}
        onClose={() => setSelectedRegionId(null)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        currentKey={geminiApiKey}
        onSaveKey={saveGeminiApiKey}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
