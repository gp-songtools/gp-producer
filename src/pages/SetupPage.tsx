import GettingStarted from '../components/onboarding/GettingStarted';
import { useProjectStore } from '../store/projectStore';
import AudioBriefPanel from '../components/setup/AudioBriefPanel';
import AudioPlayer from '../components/setup/AudioPlayer';
import FromSongSpec from '../components/setup/FromSongSpec';
import LipSyncCard from '../components/setup/LipSyncCard';
import LrcInput from '../components/setup/LrcInput';
import ReadyChecklist from '../components/setup/ReadyChecklist';
import RuntimeInput from '../components/setup/RuntimeInput';
import VisionForm from '../components/setup/VisionForm';
import StyleFromVideo from '../components/setup/StyleFromVideo';

export default function SetupPage() {
  const projectId = useProjectStore((s) => s.project?.id);
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <GettingStarted compact openProjectId={projectId} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-4">
        <FromSongSpec />
        <LrcInput />
        <RuntimeInput />
        <AudioPlayer />
        <LipSyncCard />
        <VisionForm />
        <StyleFromVideo />
        <AudioBriefPanel />
      </div>
      <ReadyChecklist />
      </div>
    </div>
  );
}
