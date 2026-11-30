GP Producer download helper
===========================

What it does
  When GP Producer finishes sending a scene to Google Flow, this small extension can save that clip to your
  computer, named after the scene (for example 02_Verse1_20-32.mp4), in the folder
  Downloads/GP Producer/ . It does not upscale anything, so it never uses Flow credits.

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

To update it
  Replace the files in the folder with the new ones, then click the circular arrow on its card at
  chrome://extensions.

To remove it
  Click "Remove" on its card at chrome://extensions, then delete the folder.

What it can see and do
  - It only answers the GP Producer page (gp-songtools.github.io) and nothing else.
  - It only fetches Google addresses, and only when GP Producer asks it to save a clip.
  - It checks that the link is a real video before saving.
  - Permissions: "downloads" (to save the file) and access to Google's own hosts (to reach the clip with your
    login). It reads no other site and sends nothing anywhere.
