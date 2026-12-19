/// <reference types="@motion-canvas/core/project" />
// Static entry for deployments without a dev server (Vercel): boots the
// studio editor with the demo project.
import project from '../demo/src/project.ts?project';
import {editor} from '../src/main';

editor(project);
