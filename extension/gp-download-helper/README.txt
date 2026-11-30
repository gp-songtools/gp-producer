GP Producer download helper (version 1.6.0)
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

Automatic saving
  When GP Producer says a scene has finished, the helper looks for that clip's thumbnail on your Flow tab and hovers
  over it for you (and, if that isn't enough, presses the play button on that tile), so Flow loads the video. Then it
  saves the clip. The Flow tab has to be open and visible: Chrome doesn't load previews in a hidden tab. It only moves
  the pointer over the tile and presses a button whose label says "play"; it never presses anything else.
  If it can't find the thumbnail, it says so, and you can hover over the clip yourself.

How it picks the clip
  When it can tell which preview picture a video belongs to, it uses exactly that clip. Otherwise (and for a scene
  sent in an earlier visit to the page) it falls back to the rules below.
  It notes the video addresses your Flow tab loads (only the address), two ways: from the browser's network events
  and from a small script on Flow pages that reports the addresses and lengths of the page's video elements. When GP Producer says a scene has finished,
  it takes the newest video that appeared since that scene was sent and is the right length (to within half a second). So keep the Flow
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
  - It watches only the addresses of videos that Flow's page loads from Google's video host (googlevideo.com), and
    keeps the last 60 of them in the browser's temporary session storage. It reads no page content, no other site
    and no video data, and it sends nothing anywhere.
  - A small script (content.js) runs only on flow.google.com and labs.google pages. All it does is report the
    addresses and lengths of the page's video elements to the helper.
  - Permissions: "downloads" (to save the file), "webRequest" (to see those addresses, observing only: it can't
    block or change anything), "storage" (to remember them), access to googlevideo.com and flow.google.com (to
    check that a clip's link really is a video, and to save it with your login), and the script on Flow pages. After updating, reload your Flow tab once so the script starts.
