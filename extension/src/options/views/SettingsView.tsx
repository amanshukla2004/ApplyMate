/*
 * Purpose: Options view for configuring AI toggle, provider (Groq/Gemini), BYOK API key, model selection, UI/sound/theme toggles, JSON backup export/import, and full data wipe.
 * Main exports/functions: SettingsViewProps interface, SettingsView component.
 * Connections: Imports AppSettings (types/profile.ts), aiConfig helpers, storageService, chromeStorageClient, and UI primitives; rendered by Options.tsx; touches chrome.storage.local ('jobmate_settings') via chromeStorageClient and all stores via storageService.
 * Assumptions/risks: API key is stored in plain text inside chrome.storage.local ('jobmate_settings'); calls fetchAvailableModels (network request to Groq/Gemini) when user clicks model refresh.
 */
import React, { useState, useRef, useEffect } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Switch';
import { Pill } from '../../components/ui/Pill';
import { AppSettings } from '../../types/profile';
import {
  DEFAULT_AI_MODELS,
  SupportedAiProvider,
  detectProviderFromApiKey,
  fetchAvailableModels,
  sanitizeModelId,
} from '../../services/ai/aiConfig';

export interface SettingsViewProps {
  settings: AppSettings | null;
  onUpdateSettings: (updated: Partial<AppSettings>) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (json: string) => Promise<void>;
  onWipeData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onWipeData,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState(settings?.aiApiKey || '');
  const [provider, setProvider] = useState<SupportedAiProvider>(
    settings?.aiProvider === 'gemini' ? 'gemini' : 'groq'
  );
  const [modelInput, setModelInput] = useState(settings?.aiModel || '');
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelStatusMsg, setModelStatusMsg] = useState<string | null>(null);
  const [detectedHint, setDetectedHint] = useState<string | null>(null);
  const [wipeConfirmStep, setWipeConfirmStep] = useState(false);
  const [deleteInputText, setDeleteInputText] = useState('');
  const [wipeSuccess, setWipeSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setApiKeyInput(settings?.aiApiKey || '');
    setProvider(settings?.aiProvider === 'gemini' ? 'gemini' : 'groq');
    setModelInput(settings?.aiModel || '');
    setAvailableModels([]);
    setModelStatusMsg(null);
    setDetectedHint(null);
  }, [settings?.aiApiKey, settings?.aiProvider, settings?.aiModel]);

  const isAiEnabled = settings?.aiEnabled ?? false;
  const hasKey = Boolean(apiKeyInput.trim() || settings?.aiApiKey);

  const handleKeyChange = (val: string) => {
    setApiKeyInput(val);
    setModelStatusMsg(null);
    const detected = detectProviderFromApiKey(val);
    if (detected && detected !== provider) {
      setProvider(detected);
      setModelInput('');
      setAvailableModels([]);
      setDetectedHint(
        `Detected ${detected === 'groq' ? 'Groq' : 'Google Gemini'} key — switched provider automatically.`
      );
      onUpdateSettings({
        aiApiKey: val,
        aiEnabled: Boolean(val.trim()),
        aiProvider: detected,
        aiModel: undefined,
      });
      return;
    }

    setDetectedHint(null);
    onUpdateSettings({ aiApiKey: val, aiEnabled: Boolean(val.trim()) });
  };

  const handleProviderChange = (val: SupportedAiProvider) => {
    setProvider(val);
    setModelInput('');
    setAvailableModels([]);
    setModelStatusMsg(null);
    setDetectedHint(null);
    onUpdateSettings({ aiProvider: val, aiModel: undefined });
  };

  const handleModelChange = (val: string) => {
    setModelInput(val);
    const sanitized = sanitizeModelId(val);
    onUpdateSettings({ aiModel: sanitized ?? undefined });
  };

  const handleLoadModels = async () => {
    const key = (apiKeyInput || settings?.aiApiKey || '').trim();
    setLoadingModels(true);
    setModelStatusMsg(null);
    const result = await fetchAvailableModels(provider, key);
    setLoadingModels(false);

    if (result.error) {
      setModelStatusMsg(result.error);
      return;
    }

    setAvailableModels(result.models);
    if (result.models.length > 0) {
      setModelStatusMsg(`Loaded ${result.models.length} active models from ${provider === 'groq' ? 'Groq' : 'Gemini'}.`);
    } else {
      setModelStatusMsg('No text-generation models returned for this key.');
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const content = evt.target?.result as string;
      if (content) {
        try {
          await onImportBackup(content);
        } catch (err) {
          console.warn('Backup import error:', err);
        }
      }
    };
    reader.readAsText(file);
  };

  const handleWipeConfirm = async () => {
    if (deleteInputText === 'DELETE') {
      await onWipeData();
      setWipeSuccess(true);
      setWipeConfirmStep(false);
    }
  };

  return (
    <div className="view" id="v-settings">
      <div className="stack">
        {/* AI Copilot Card */}
        <Card>
          <div className="row sp">
            <div>
              <h2 style={{ fontSize: '22px' }}>AI Copilot</h2>
              <p className="hint">Drafts answers from your saved experience and projects.</p>
            </div>
            <Switch
              checked={isAiEnabled}
              onChange={(checked) => onUpdateSettings({ aiEnabled: checked })}
              label="AI Copilot"
            />
          </div>

          <form className="grid2" style={{ marginTop: '16px' }} onSubmit={(e) => e.preventDefault()}>
            <div>
              <label className="f" htmlFor="pv">AI provider</label>
              <select
                className="in"
                id="pv"
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as SupportedAiProvider)}
              >
                <option value="groq">Groq</option>
                <option value="gemini">Google Gemini</option>
              </select>
            </div>
            <div>
              <label className="f" htmlFor="ak">API key</label>
              <input
                className="in"
                id="ak"
                type="password"
                placeholder="Paste API key here"
                value={apiKeyInput}
                onChange={(e) => handleKeyChange(e.target.value)}
              />
              <p className="hint">
                {detectedHint || 'Stored only in your local Chrome browser storage.'}
              </p>
            </div>
          </form>

          <div style={{ marginTop: '12px' }}>
            <label className="f" htmlFor="am">Model (optional)</label>
            <div className="row" style={{ gap: '8px', alignItems: 'center' }}>
              <input
                className="in"
                id="am"
                list="ai-model-options"
                placeholder={`Default: ${DEFAULT_AI_MODELS[provider]}`}
                value={modelInput}
                onChange={(e) => handleModelChange(e.target.value)}
                style={{ flex: 1 }}
              />
              <datalist id="ai-model-options">
                {Array.from(new Set([DEFAULT_AI_MODELS[provider], ...availableModels])).map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <Button
                type="button"
                variant="soft"
                onClick={handleLoadModels}
                disabled={loadingModels || !hasKey}
              >
                {loadingModels ? 'Loading...' : 'Load models'}
              </Button>
            </div>
            <p className="hint">
              {modelStatusMsg || `Leave blank to use ${DEFAULT_AI_MODELS[provider]}, or load active models from your key.`}
            </p>
          </div>

          <div style={{ marginTop: '12px' }}>
            <Pill variant={hasKey ? 'm' : 'r'}>
              {hasKey ? 'API key saved' : 'API key missing'}
            </Pill>
          </div>
        </Card>

        {/* Backup and Restore Card */}
        <Card>
          <h2 style={{ fontSize: '22px' }}>Backup and restore</h2>
          <p className="hint" style={{ margin: '4px 0 14px' }}>
            Export everything as a single JSON file, or restore from a previous backup.
          </p>
          <div className="row">
            <Button variant="soft" onClick={onExportBackup}>
              Export backup
            </Button>
            <Button variant="soft" onClick={() => fileInputRef.current?.click()}>
              Import backup
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleFileImport}
            />
          </div>
        </Card>

        {/* Appearance Card */}
        <Card>
          <h2 style={{ fontSize: '22px' }}>Appearance</h2>
          <p className="hint" style={{ margin: '4px 0 14px' }}>
            Use the Light / Dark theme toggle in the bottom-left sidebar.
          </p>
        </Card>

        {/* Wipe Data Card */}
        <Card>
          <h2 style={{ fontSize: '22px' }}>Wipe all local data</h2>
          <p className="hint" style={{ margin: '4px 0 14px' }}>
            Deletes your profile, resumes, answers, and pipeline from this browser. This cannot be undone.
          </p>

          <div id="wz">
            {wipeSuccess ? (
              <Pill variant="m">All local data wiped successfully</Pill>
            ) : !wipeConfirmStep ? (
              <Button variant="danger" onClick={() => setWipeConfirmStep(true)}>
                Wipe all data
              </Button>
            ) : (
              <div className="stack" style={{ maxWidth: '360px' }}>
                <label className="f" htmlFor="wc">Type DELETE to confirm</label>
                <div className="row">
                  <input
                    className="in"
                    id="wc"
                    style={{ maxWidth: '180px' }}
                    value={deleteInputText}
                    onChange={(e) => setDeleteInputText(e.target.value)}
                    autoFocus
                  />
                  <Button
                    variant="danger"
                    disabled={deleteInputText !== 'DELETE'}
                    onClick={handleWipeConfirm}
                  >
                    Wipe now
                  </Button>
                  <Button variant="soft" onClick={() => setWipeConfirmStep(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
