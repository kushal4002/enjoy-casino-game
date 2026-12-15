# Confidence Casino Live for GitHub Pages

This build uses static HTML, CSS, and JavaScript. It contains all 10 Order Status Agent questions and their four answer choices, two Double Down hands, casino sounds, and scoring based on stake, response time, and correctness.

## Publish

1. Extract this ZIP. Copy the extracted files into the folder your GitHub Pages site publishes from. Keep `index.html`, `styles.css`, `questions.js`, `room.js`, and `game.js` together at that level. Include the empty `.nojekyll` file if you publish from a branch.
2. If you need to check the publishing folder, open the repository’s **Settings → Pages**. For a branch-based deployment, use **Deploy from a branch** and select the branch and folder containing the files.
3. Open the GitHub Pages URL after deployment. No Node.js installation, build step, or database setup is needed.

## Play

- **Live room.** Open the plain published site URL and choose **Host a room**. In the lobby, choose **Copy player invite**. The host tab’s address bar also updates to the same shareable URL, which ends in `?room=ROOMCODE`. The invite opens a player-only form. Participants enter their name and click **Take a seat**. They see the question as soon as the host clicks **Deal First Hand**.
- **Solo.** Click **Play solo** to use the same question deck and scoring offline. You can open the extracted `index.html` directly for solo play.
- **Sounds.** Click **Enable sound** on each device where you want audio.

The host’s browser runs the shared room and times bets as they arrive. Keep the host tab open and the device awake. A player can refresh their original tab to reconnect to their seat while the host room remains open. Refreshing or closing the host tab ends the room.

Live play uses the PeerJS Cloud signaling service and browser WebRTC data channels. It also loads the pinned PeerJS client from jsDelivr. The network must permit those connections. Test from an outside network before your presentation, especially if participants use a corporate VPN or firewall.

The answer key is part of the static files. Players can inspect it in their browser’s source, so treat this as a presentation game or practice activity.

GitHub Pages instructions: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

PeerJS connection information: https://peerjs.com/client/faq
