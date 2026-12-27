import Clarity from '@microsoft/clarity';

// Empty in development unless you want to test, like the Meta Pixel id.
const projectId = import.meta.env.VITE_CLARIFY_PROJECT_ID;

/** Load Microsoft Clarity. Does nothing without a project id. Events sent before the script arrives are queued. */
export const initClarity = () => {
    if (projectId) Clarity.init(projectId);
};

/** Record a custom event. Clarity events are a name only, with no data. Called by src/lib/pixel.js. */
export const clarityEvent = (name) => {
    if (projectId && typeof window !== 'undefined' && window.clarity) Clarity.event(name);
};
