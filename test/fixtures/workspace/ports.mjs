import {
  REV_R1,
  SAMPLE_TEXT,
  SECTION_EVENTS,
  SECTION_MAIN,
  SESSION_A,
  SESSION_B,
} from "./expected.mjs";
import { attachPublicationPorts } from "./publication-ports.mjs";

function cloneDocument(snapshot) {
  return structuredClone(snapshot);
}

/**
 * Подставной порт проекта и журнал для модульных проверок Workspace.
 */
export function createWorkspaceTestPorts(options = {}) {
  const journal = {
    readCalls: 0,
    publicationCalls: [],
    releaseSession: [],
    commandCalls: [],
  };

  let nextSession = 0;
  const sessionSequence = options.sessionSequence ?? [SESSION_A, SESSION_B];
  let currentDocument = {
    sessionId: null,
    revision: REV_R1,
    sectionId: SECTION_MAIN,
    text: SAMPLE_TEXT,
  };

  const projectPort = {
    readDocument() {
      journal.readCalls += 1;
      if (!currentDocument.sessionId) {
        return null;
      }
      return cloneDocument(currentDocument);
    },
    acceptPublication(sessionId, revision, body = {}) {
      journal.publicationCalls.push({ sessionId, revision, body });
      if (currentDocument.sessionId !== sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      currentDocument = {
        ...currentDocument,
        sessionId,
        revision,
        text: body.text ?? currentDocument.text,
        sectionId: body.sectionId ?? currentDocument.sectionId,
      };
      return { accepted: true, snapshot: cloneDocument(currentDocument) };
    },
    releaseSession(sessionId) {
      journal.releaseSession.push(sessionId);
    },
  };

  const commandPort = {
    async open(_intent) {
      journal.commandCalls.push({ type: "open", intent: _intent });
      if (_intent?.fail) {
        return { ok: false, reason: _intent.reason ?? "aborted" };
      }
      const sessionId = sessionSequence[nextSession] ?? `session-${nextSession + 1}`;
      nextSession += 1;
      currentDocument = {
        sessionId,
        revision: REV_R1,
        sectionId: _intent?.sectionId ?? SECTION_MAIN,
        text: _intent?.text ?? SAMPLE_TEXT,
      };
      return { ok: true, sessionId, revision: REV_R1, snapshot: cloneDocument(currentDocument) };
    },
    async import(_intent) {
      journal.commandCalls.push({ type: "import", intent: _intent });
      const sessionId = sessionSequence[nextSession] ?? `session-${nextSession + 1}`;
      nextSession += 1;
      currentDocument = {
        sessionId,
        revision: REV_R1,
        sectionId: _intent?.sectionId ?? SECTION_MAIN,
        text: _intent?.text ?? SAMPLE_TEXT,
      };
      return { ok: true, sessionId, revision: REV_R1, snapshot: cloneDocument(currentDocument) };
    },
    async clear(_intent = {}) {
      journal.commandCalls.push({ type: "clear", intent: _intent });
      const sessionId = sessionSequence[nextSession] ?? `session-${nextSession + 1}`;
      nextSession += 1;
      currentDocument = {
        sessionId,
        revision: REV_R1,
        sectionId: SECTION_MAIN,
        text: SAMPLE_TEXT,
      };
      return { ok: true, sessionId, revision: REV_R1, snapshot: cloneDocument(currentDocument) };
    },
    async runCommand(intent) {
      journal.commandCalls.push({ type: "command", intent });
      if (intent?.failPort) {
        return { ok: false, reason: "port-refused" };
      }
      if (intent?.sessionId && intent.sessionId !== currentDocument.sessionId) {
        return { ok: false, reason: "stale-session" };
      }
      return { ok: true };
    },
    deliverAsyncResult(intent) {
      journal.commandCalls.push({ type: "deliver", intent });
      return projectPort.acceptPublication(intent.sessionId, intent.revision, intent.body ?? {});
    },
  };

  const bundle = {
    projectPort,
    commandPort,
    journal,
    getDocument: () => cloneDocument(currentDocument),
    setDocument: (next) => {
      currentDocument = cloneDocument(next);
    },
  };

  if (options.publication) {
    attachPublicationPorts(bundle);
  }

  return bundle;
}