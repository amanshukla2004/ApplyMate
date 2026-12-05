/*
 * Purpose: Options view for creating, duplicating, renaming, deleting, and switching active candidate profiles.
 * Main exports/functions: ProfilesViewProps interface, ProfilesView component.
 * Connections: Imports ProfileMeta (types/profile.ts) and UI primitives; rendered by Options.tsx (backed by profileService).
 * Assumptions/risks: Profile switching triggers Options.tsx handlers which send PROFILE_UPDATED (not currently handled by SidePanel or MessageRouter).
 */
/**
 * ProfilesView — Dashboard UI for creating, duplicating, renaming, deleting,
 * and switching the active user profile.
 * Connects with: `Options.tsx` and `services/profileService.ts`.
 */
import React, { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Pill } from '../../components/ui/Pill';
import { ProfileMeta } from '../../services/profileService';

export interface ProfilesViewProps {
  profiles: ProfileMeta[];
  activeProfileId: string;
  onSetActive: (id: string) => Promise<void>;
  onCreate: (name: string, duplicateFromId?: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  profiles,
  activeProfileId,
  onSetActive,
  onCreate,
  onRename,
  onDelete,
}) => {
  const [newName, setNewName] = useState('');
  const [duplicateFrom, setDuplicateFrom] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCreate = async () => {
    if (!newName.trim() || busy) return;
    setBusy(true);
    try {
      await onCreate(newName.trim(), duplicateFrom || undefined);
      setNewName('');
      setDuplicateFrom('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: '16px' }}>
      <Card className="stack" style={{ gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px' }}>Profiles</h2>
          <p className="hint" style={{ margin: '4px 0 0', fontSize: '13px' }}>
            Create separate profiles for different roles (e.g. Frontend, Backend, Product Manager). Whichever profile is active is used by Import with AI and all autofill forms.
          </p>
        </div>

        <div className="row" style={{ gap: '8px', flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: '1 1 200px' }}
            placeholder="New profile name (e.g. Product Manager)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreate();
            }}
          />
          <select
            className="input"
            style={{
              width: 'auto',
              minWidth: '170px',
              background: 'var(--surface)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
            value={duplicateFrom}
            onChange={(e) => setDuplicateFrom(e.target.value)}
          >
            <option value="">Start blank</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                Duplicate: {p.name}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={handleCreate} disabled={!newName.trim() || busy}>
            + Create Profile
          </Button>
        </div>
      </Card>

      <div className="stack" style={{ gap: '10px' }}>
        {profiles.map((p) => {
          const isActive = p.id === activeProfileId;
          const isEditing = editingId === p.id;
          return (
            <Card key={p.id} className="row sp" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <div className="row" style={{ gap: '10px', flex: '1 1 220px' }}>
                {isEditing ? (
                  <input
                    className="input"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && editingName.trim()) {
                        await onRename(p.id, editingName.trim());
                        setEditingId(null);
                      }
                    }}
                    autoFocus
                  />
                ) : (
                  <div>
                    <strong style={{ fontSize: '15px' }}>{p.name}</strong>
                    <div className="hint" style={{ fontSize: '11.5px' }}>
                      {isActive ? 'Currently active for autofill & AI import' : 'Inactive'}
                    </div>
                  </div>
                )}
                {isActive && <Pill variant="m">Active</Pill>}
              </div>

              <div className="row" style={{ gap: '8px', flexWrap: 'wrap' }}>
                {!isActive && (
                  <Button size="sm" onClick={() => onSetActive(p.id)}>
                    Set Active
                  </Button>
                )}
                {isEditing ? (
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={async () => {
                      if (editingName.trim()) {
                        await onRename(p.id, editingName.trim());
                      }
                      setEditingId(null);
                    }}
                  >
                    Save Name
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => {
                      setEditingId(p.id);
                      setEditingName(p.name);
                    }}
                  >
                    Rename
                  </Button>
                )}
                {profiles.length > 1 && (
                  <Button size="sm" variant="soft" onClick={() => onDelete(p.id)}>
                    Delete
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
