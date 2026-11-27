const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const requests = {
  ScriptCore: ['TaskStateCollection::ReadTask', 'TaskStateCollection::WriteTask', 'TaskStateCollection::Read', 'SavedTaskContext::Patch', 'SavedTaskContext::Restore', 'ScriptProxy::PreSimulate', 'ScriptProxy::RestoreSavedTaskContext', 'LoadSaveManager::SaveObjectStack', 'LoadSaveManager::BeginLoadObjects', 'LoadSaveManager::EndSaveObjects', 'LoadSaveManager::LoadObjectStack', 'LoadSaveManager::RestoreObjectStack', 'LoadSaveManagerTask::Simulate'],
  Sims3GameplaySystems: ['InteractionQueue::OnLoadFixup', 'OptionsModel::SaveGameTask', 'OptionsModel::SaveGameSynchronous'],
  SimIFace: ['Simulator::Sleep', 'Simulator::CheckYieldingContext'],
};
const out = path.join(root, 'artifacts/save-resume-investigation');
requests.ScriptCore.push('LoadSaveManager::GetObjectGroup', 'LoadSaveManager::BeginSaveObjects', 'LoadSaveManager::EndLoadObjects', 'LoadSaveManager::TestTaskSave');
requests.ScriptCore.push('LoadSaveManager::SaveGame', 'GameUtils::Pause', 'GameUtils::Unpause');
fs.mkdirSync(out, {recursive: true});
for (const [assembly, methods] of Object.entries(requests)) {
  const source = fs.readFileSync(path.join(root, 'artifacts/autoload-managed', `managed-flow-${assembly}-all.il`), 'utf8');
  for (const method of methods) {
    const end = source.indexOf(`} // end of method ${method}\r`);
    if (end < 0) throw new Error(`Missing: ${method}`);
    const start = source.lastIndexOf('\n  .method ', end);
    const line = source.slice(0, start).split('\n').length + 1;
    const body = source.slice(start + 1, source.indexOf('\n', end));
    fs.writeFileSync(path.join(out, method.replaceAll('::', '-') + '.il'), body + '\n');
    console.log(`${assembly}:${line} ${method}`);
  }
}
