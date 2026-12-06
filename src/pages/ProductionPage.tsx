import { Link, Navigate, useParams } from 'react-router-dom';
import FlowQueueCard from '../components/production/FlowQueueCard';
import ShotsCard from '../components/production/ShotsCard';
import ClipFilesCard from '../components/production/ClipFilesCard';
import SongSpecPanel from '../components/production/SongSpecPanel';
import ProductionDeck from '../components/production/ProductionDeck';
import SceneStepper from '../components/production/SceneStepper';
import { resolveScene } from '../lib/production';
import { useProjectStore } from '../store/projectStore';

export default function ProductionPage() {
  const { sceneNo } = useParams();
  const project = useProjectStore((s) => s.project!);
  const anchors = useProjectStore((s) => s.anchors);
  const scenes = useProjectStore((s) => s.scenes);
  const scene = resolveScene(scenes, sceneNo);

  if (!scene)
    return (
      <div className="mx-auto max-w-xl">
        <SongSpecPanel scenes={scenes} />
        <div className="rounded border border-neutral-800 p-6 text-center">
          <p className="text-neutral-300">There is no blueprint yet, so there are no scenes to produce.</p>
          <Link to={`/p/${project.id}/blueprint`} className="mt-3 inline-block rounded bg-accent px-3 py-2 text-sm font-medium text-accent-fg">Go to Blueprint</Link>
        </div>
      </div>
    );

  // Normalise the URL when it named a scene that doesn't exist (or none), so Prev/Next and reloads agree.
  if (String(scene.scene) !== sceneNo) return <Navigate to={`/p/${project.id}/production/${scene.scene}`} replace />;

  return (
    <div className="mx-auto max-w-4xl">
      <ClipFilesCard scenes={scenes} projectId={project.id} />
      <ShotsCard scenes={scenes} projectName={project.name} projectId={project.id} />
      <FlowQueueCard scenes={scenes} />
      <SongSpecPanel scenes={scenes} />
      <div className="space-y-4">
        {/* Persistent, so moving between scenes is announced. */}
        <p role="status" className="sr-only">Scene {scene.scene} of {scenes.length}: {scene.section}</p>
        {/* Not re-created per scene, so keyboard focus stays on Previous/Next while you step through. */}
        <SceneStepper projectId={project.id} scenes={scenes} current={scene.scene} />
        <ProductionDeck key={scene.scene} scene={scene} scenes={scenes} anchors={anchors} lrc={project.lrcLines} projectId={project.id} />
      </div>
    </div>
  );
}
