# User Personas

## 1. Persona scope

Praesidium is being built for personal use. The product has one primary user persona rather than a set of invented market segments. This document describes the user's jobs and needs in product terms; it does not imply that the app supports accounts or multiple users.

## 2. Primary persona: the student knowledge organiser

**Profile**
- A computer science student organising learning material across academic semesters.
- Uses a Linux desktop or laptop.
- Keeps notes in folders and files.
- Is comfortable exploring developer tools and learning new workflows.
- Wants a polished desktop experience but values reliable data storage over visual effects.

**Goals**
- Keep every semester and subject organised.
- Understand the overall structure of study notes at a glance.
- Find a note without manually opening many nested folders.
- Connect related concepts across subjects or semesters.
- Capture rough thoughts without prematurely turning each one into a formal note.
- Convert useful ideas into durable notes.
- Retain direct ownership of all note files.

**Pain points**
- Notes can become scattered across nested folders.
- A conventional file tree does not make cross-note relationships obvious.
- Brainstorming can be mixed into finished notes or lost in temporary documents.
- A visually attractive tool is not useful if it risks corrupting or locking away content.
- Repeated manual navigation makes it harder to see the broader knowledge structure.

**Typical tasks**
1. Open the workspace and choose a semester.
2. Open a subject and inspect its notes.
3. Search for a concept and open its note.
4. Add a `[[wikilink]]` to a related note.
5. Add a rough idea to the subject board.
6. Move the idea from Raw to Exploring or Decided.
7. Promote the idea into a Markdown note.
8. Reopen the workspace later and continue where they left off.

**Needs from Praesidium**
- Reliable folder scanning and navigation.
- Fast, understandable graph interactions.
- Plain Markdown files.
- Clear save and conflict states.
- A simple board that does not become a complex project-management system.
- Calm motion, good typography, and a dark grey/black interface.
- Offline operation and no account setup.

## 3. Usage environment

- Desktop window with keyboard and mouse/trackpad.
- May have a large study workspace with many notes.
- May edit files externally in another editor.
- May temporarily lose access to a folder, removable drive, or mounted filesystem.
- May use the application without an internet connection.

The application must therefore provide both graph and conventional navigation, and it must treat external filesystem changes as a normal condition.

## 4. Accessibility and interaction needs

Even though the initial product has one primary user, it should avoid unnecessary interaction barriers:
- Important actions should be keyboard-accessible.
- Graph dragging must not be the only navigation method.
- Focus indicators must remain visible in the dark theme.
- Text must remain readable at supported desktop scaling levels.
- Animations should be restrained and respect reduced-motion settings where possible.
- Status should be conveyed with text or icons as well as colour.

## 5. Not a target persona

The following are deliberately not target users in the current release:
- Teams collaborating on shared notes.
- Organisations requiring access control and audit logs.
- Users expecting cloud sync across devices.
- Users expecting an AI tutor or AI writing assistant.
- Mobile-first users.

Supporting these groups would materially change product architecture and is not implied by the current requirements.
