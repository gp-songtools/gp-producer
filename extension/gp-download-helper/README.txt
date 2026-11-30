GP Producer download helper (version 1.2.0)
===========================================

What it does
  Flow's own extension keeps finished clips in its gallery. This small extension watches your open Google Flow tab
  for the video of each new clip. When GP Producer finishes sending a scene to Flow, it saves that clip to your
  computer, named after the scene (for example 02_Verse1_20-32.mp4), in the folder Downloads/GP Producer/ .
  It does not upscale anything, so it never uses Flow credits.

How to install (once)
  1. Unzip the file you downloaded from GP Producer, and put the folder somewhere permanent. Chrome reads the
     extension from that folder every time it starts, so don't delete or move it afterwards.
  2. In Chrome, open the address  chrome://extensions
  3. Turn on "Developer mode" (the switch at the top right).
  4. Click "Load unpacked" and choose the folder that contains manifest.json.
  5. Go back to GP Producer, reload the page, open the Production tab and click "Check connection".
     It should say the download helper is installed.

If Chrome shows a "Disable developer mode extensions" message when it starts, choose Cancel (or keep it
enabled). That message appears for every extension loaded from a folder.

How it picks the clip
  It notes the video addresses your Flow tab loads (only the address). When GP Producer says a scene has finished,
  it takes the newest video that appeared since that scene was sent and is about the right length. So keep the Flow
  tab open and visible while clips generate. Flow may not load a clip's video until it is played. If the helper
  doesn't see it load, it says what it did see and saves nothing: play the clip once in Flow, then click
  "Save clip from Flow" under the scene in GP Producer (no new generation, no credits).
  Check the first few saved clips to make sure each file holds the scene it is named after.

To update it
  Replace the files in the folder with the new ones, then click the circular arrow on its card at
  chrome://extensions. (If the permissions change, Chrome may ask you to accept them.)

To remove it
  Click "Remove" on its card at chrome://extensions, then delete the folder.

What it can see and do
  - It only answers the GP Producer page (gp-songtools.github.io) and nothing else.
  - It watches only the addresses of video requests that Flow's page makes to Google's video host
    (googlevideo.com), and keeps the last 60 of them in the browser's temporary session storage. It reads no page
    content, no other site and no video data, and it sends nothing anywhere.
  - Permissions: "downloads" (to save the file), "webRequest" (to see those addresses, observing only: it can't
    block or change anything), "storage" (to remember them) and access to googlevideo.com.
