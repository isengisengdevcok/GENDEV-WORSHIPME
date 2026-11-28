import React from 'react';
import { WorshipProvider, useWorshipStore } from '@/src/stores/useWorshipStore';
import { OperatorLayout } from '@/src/layouts/OperatorLayout';
import { EasyWorshipConsole } from '@/src/pages/EasyWorshipConsole';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { LivePresentationPage } from '@/src/pages/LivePresentationPage';
import { LyricsLibraryPage } from '@/src/pages/LyricsLibraryPage';
import { BibleVoicePage } from '@/src/pages/BibleVoicePage';
import { AiStudioPage } from '@/src/pages/AiStudioPage';
import { MediaLibraryPage } from '@/src/pages/MediaLibraryPage';
import { WorshipPlannerPage } from '@/src/pages/WorshipPlannerPage';
import { MediaPlayerPage } from '@/src/pages/MediaPlayerPage';
import { StageDisplayPage } from '@/src/pages/StageDisplayPage';
import { RemoteControllerPage } from '@/src/pages/RemoteControllerPage';
import { SettingsPage } from '@/src/pages/SettingsPage';
import { HelpAboutPage } from '@/src/pages/HelpAboutPage';
import { ProjectorOutputView } from '@/src/pages/ProjectorOutputView';
import { StageDisplayCanvas } from '@/src/pages/StageDisplayView';
import { RemoteMobileView } from '@/src/pages/RemoteMobileView';

function MainRouter() {
  const { activePage } = useWorshipStore();

  switch (activePage) {
    case 'easyworship':
      return <EasyWorshipConsole />;
    case 'dashboard':
      return <DashboardPage />;
    case 'presentation':
      return <LivePresentationPage />;
    case 'lyrics':
      return <LyricsLibraryPage />;
    case 'bible':
      return <BibleVoicePage />;
    case 'ai-studio':
      return <AiStudioPage />;
    case 'media-library':
      return <MediaLibraryPage />;
    case 'worship-planner':
      return <WorshipPlannerPage />;
    case 'media-player':
      return <MediaPlayerPage />;
    case 'stage-display':
      return <StageDisplayPage />;
    case 'remote-controller':
      return <RemoteControllerPage />;
    case 'settings':
      return <SettingsPage />;
    case 'help':
      return <HelpAboutPage />;
    default:
      return <EasyWorshipConsole />;
  }
}

export default function App() {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const viewMode = params?.get('view');

  return (
    <WorshipProvider>
      {viewMode === 'projector' ? (
        <ProjectorOutputView />
      ) : viewMode === 'stage' ? (
        <StageDisplayCanvas standalone />
      ) : viewMode === 'remote' ? (
        <RemoteMobileView />
      ) : (
        <OperatorLayout>
          <MainRouter />
        </OperatorLayout>
      )}
    </WorshipProvider>
  );
}
