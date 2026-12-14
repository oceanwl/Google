# Notes iOS PWA

An iOS-compatible Progressive Web App configured for static hosting on GitHub Pages.

## Deploy to GitHub Pages

1. Push this repository to GitHub on the `main` (or `master`) branch.
2. In your GitHub repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. The included `.github/workflows/deploy.yml` workflow will build `dist/` and publish the site automatically.

## Install on iPhone / iPad (iOS Safari)

1. Open your published `https://<username>.github.io/<repo>/` URL in **Safari** on iOS.
2. Tap the **Share** button in Safari's toolbar.
3. Select **Add to Home Screen**, then tap **Add**.
4. Launch the **Notes** icon from your iPhone Home Screen to run full-screen offline.
