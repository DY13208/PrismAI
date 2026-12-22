import KnowledgeAccessProvider from './knowledge.js';
import ConversationSharingProvider from './conversation-sharing.js';
import SubmissionProvider from './submission.js';
import ProjectsAccessProvider from './projects-access.js';
import ReleasesAccessProvider from './releases-access.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

const serviceProviders: readonly ApplicationServiceProviderConstructor[] = [
  KnowledgeAccessProvider,
  SubmissionProvider,
  ConversationSharingProvider,
  ProjectsAccessProvider,
  ReleasesAccessProvider,
];

export default serviceProviders;

