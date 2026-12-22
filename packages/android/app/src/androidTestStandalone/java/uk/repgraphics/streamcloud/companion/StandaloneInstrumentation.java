package uk.repgraphics.streamcloud.companion;

import android.Manifest;
import android.app.Activity;
import android.app.Instrumentation;
import android.app.UiAutomation;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.view.accessibility.AccessibilityNodeInfo;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;

public final class StandaloneInstrumentation extends Instrumentation {
    private static final String SETTINGS_NAME = "streamcloud-v3-settings.json";
    private static final String SETTINGS_BYTES = "{\"fixture\":true}";

    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        Bundle output = new Bundle();
        try {
            new AndroidAuthStore(getTargetContext()).clear();
            Activity activity = openStandalone();
            WebView web = loadedWebView(activity);
            await(() -> fillsSafeArea(web), "the app left extra space between the WebView and the system bars");
            verifyBridgeRejection(web);
            verifyPowerCommandPolicy();
            output.putString("bridge", "Android bridge reports a blocked request");
            reportProgress("WebRTC loopback");
            verifyWebRtc(web);
            output.putString("webrtc", "Android WebView ICE and data channel passed");
            reportProgress("Native fullscreen and file picker");
            verifyFullscreen(activity, web);
            output.putString("stream", "Fullscreen playback surface passed");
            verifyArtworkPolicy(web);
            output.putString("artwork", "Artwork cache and packaged content policy passed");
            verifyFileSave(web);
            output.putString("export", "File export through Android picker passed");
            verifySettingsImport(web);
            output.putString("import", "Settings import through Android picker passed");
            verifyExport(web, "streamcloud-session-history.csv", "text/csv", "mode,outcome\r\nhome,ended\r\n");
            output.putString("history", "Session history CSV export passed");
            verifyExport(web, "streamcloud-v3-diagnostics.json", "application/json", "{\"mode\":\"home\"}");
            output.putString("diagnosticsExport", "StreamCloud diagnostics JSON export passed");
            reportProgress("Simulated Remote Play and fullscreen playback");
            verifyRemotePlay(activity, web);
            output.putString("consolePower", "Android accepted only supported power commands and updated the Xbox card after power off and wake");
            output.putString("guide", "Guide closed with Android Back, reached Friends, and opened the last Xbox setup");
            output.putString("remotePlay", "Remote Play wake, signaling retries, local video and cleanup passed");
            output.putString("idleWarning", "Xbox idle warning was acknowledged without ending playback");
            output.putString("reconnect", "Remote Play acknowledged the Xbox disconnect and reconnected once after the device returned online");
            output.putString("playbackToolbar", "Fullscreen Android playback toolbar passed");
            output.putString("fullscreenRecovery", "Android kept native fullscreen during a brief transport interruption");
            output.putString("touchController", "Android touch controller layout and input passed");
            output.putString("touchStickClicks", "Android touch stick clicks passed");
            output.putString("touchOpacity", "Android touch opacity changed live and persisted after reopening");
            output.putString("pictureFraming", "Android landscape picture filled the viewport and the selection persisted after reopening");
            reportProgress("Android navigation and saved preferences");
            verifyAndroidNavigation(activity, web);
            output.putString("navigation", "Android portrait and landscape navigation passed");
            verifyNativeDiagnostics(web);
            output.putString("diagnostics", "Settings opened the Android diagnostics dialog");
            verifyBackNavigation(web);
            output.putString("back", "Android Back navigated settings, profile and playback");
            output.putString("activity", "Session history cards and date filters passed");
            verifyBrowsing(web);
            output.putString("friendActivity", "Online cards and friend rows opened Xbox activity, Android Back restored focus, and the game shortcut filtered Cloud Gaming");
            output.putString("browse", "Friends and achievement filters and Android Back passed");
            verifyPreferencesReopen(activity, web);
            output.putString("storage", "Saved V3 appearance restored after reopening");
            output.putString("startup", "Android restored the chosen startup page after sign-in");
            finish(Activity.RESULT_OK, output);
        } catch (AssertionError | Exception error) {
            output.putString("failure", error.getMessage());
            finish(Activity.RESULT_CANCELED, output);
        }
    }

    private void reportProgress(String stage) {
        Bundle progress = new Bundle();
        progress.putString("stage", stage);
        sendStatus(0, progress);
    }

    private void installRemotePlayFixture(WebView web) {
        try (InputStream script = getContext().getAssets().open("remote-play-fixture.js")) {
            require("true".equals(evaluate(web, new String(script.readAllBytes(), StandardCharsets.UTF_8))),
                "Remote Play fixture could not replace the Xbox bridge");
        } catch (IOException error) {
            throw new AssertionError("Remote Play fixture could not be loaded", error);
        }
    }

    private void verifyRemotePlay(Activity activity, WebView web) {
        evaluate(web, "document.getElementById('fullscreen-fixture')?.remove()");
        installRemotePlayFixture(web);
        try {
            boolean startsAtConsoles = "true".equals(evaluate(web, """
                JSON.parse(localStorage.getItem('greenlight.v3.stream-preferences'))?.startPage === 'consoles'
                """));
            String expectedPath = startsAtConsoles ? "/consoles/" : "/home/";
            clickControl(web, "button", "Sign in with Microsoft");
            await(() -> "true".equals(evaluate(web, "location.pathname === '" + expectedPath + "'")),
                "the startup page did not open at " + expectedPath);
            clickControl(web, "nav a", "Settings");
            clickControl(web, ".v3-android-settings-nav button", "Streaming");
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const select = document.querySelector('#start-page')
                    if (!select || select.disabled) return false
                    select.value = 'consoles'
                    select.dispatchEvent(new Event('change', {bubbles:true}))
                    return JSON.parse(localStorage.getItem('greenlight.v3.stream-preferences'))?.startPage === 'consoles'
                })()
                """)), "the Android startup page preference did not save");
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const toggle = document.querySelector('#remote-auto-reconnect')
                    if (!toggle) return false
                    if (!toggle.checked) toggle.click()
                    return toggle.checked
                })()
                """)), "the automatic Remote Play reconnect setting could not be enabled");
            require("true".equals(evaluate(web, """
                (() => {
                    const resolution = document.querySelector('#remote-resolution')
                    if (!resolution || document.querySelector('#cloud-resolution option[value="1440"]')) return false
                    resolution.value = '1440'
                    resolution.dispatchEvent(new Event('change', {bubbles:true}))
                    return resolution.value === '1440'
                })()
                """)), "1440p was not available exclusively in Remote Play settings");
            await(() -> "true".equals(evaluate(web, """
                JSON.parse(localStorage.getItem('greenlight.v3.stream-preferences'))?.remoteResolution === 1440
                """)), "the Remote Play resolution was not persisted");
            clickControl(web, "nav a", "Consoles");
            clickControl(web, "article button", "Personalize", "Fixture Standby Xbox");
            await(() -> "true".equals(evaluate(web, "Boolean(document.querySelector('dialog[open]'))")),
                "console personalization did not open");
            sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            await(() -> "true".equals(evaluate(web, """
                !document.querySelector('dialog[open]') && document.querySelector('h1')?.textContent === 'My Consoles'
                """)) && windowFocused(web), "Android Back did not dismiss console personalization");
            clickControl(web, "article button", "Remote Play", "Fixture Standby Xbox");
            await(() -> "true".equals(evaluate(web, """
                document.querySelector('.v3-session-setup select')?.value === '1440'
                """)), "the Remote Play setup did not use the saved 1440p request");
            clickControl(web, ".v3-session-setup label", "Keyboard & mouse controller emulation");
            clickControl(web, ".v3-key-profiles summary", "Keyboard & mouse bindings");
            clickControl(web, ".v3-key-profiles button", "Use WASD + mouse preset");
            clickControl(web, ".v3-key-profiles button", "New profile");
            clickControl(web, ".v3-key-profiles button", "Create profile");
            clickControl(web, "button", "Back to consoles");
            clickControl(web, "article button", "Remote Play", "Fixture Standby Xbox");
            await(() -> "true".equals(evaluate(web, """
                document.querySelector('.v3-key-profiles select')?.value === 'Fixture Standby Xbox'
                    && document.querySelector('.v3-keyboard-map dd')?.textContent === 'Space'
                """)), "Remote Play did not restore the keyboard profile for this Xbox");
            clickControl(web, ".v3-key-profiles button", "Remove automatic profile");
            clickControl(web, ".v3-session-setup label", "Keyboard & mouse controller emulation");
            // The cached console card still says On when the Xbox falls asleep.
            evaluate(web, "window.remotePlayFixture.sleepDuringSetup()");
            clickControl(web, "button", "Start Remote Play");
            verifyRemotePlayReport(web);
            clickControl(web, "button", "End stream and return to setup");
            await(() -> "true".equals(evaluate(web, """
                [...document.querySelectorAll('button')].some(node => node.textContent.trim() === 'Back to consoles')
                """)), "the ended session did not return to setup");
            sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            await(() -> "true".equals(evaluate(web, "document.querySelector('h1')?.textContent === 'My Consoles'")),
                "Android Back did not exit stream setup");
            clickControl(web, "article button", "Remote Play", "Fixture Awake Xbox");
            await(() -> "true".equals(evaluate(web, """
                !!document.querySelector('.v3-session-setup') && !document.querySelector('.v3-key-profiles')
                """)), "Keyboard profile changed the device defaults");
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const input = [...document.querySelectorAll('select')].find(element =>
                        [...element.options].some(option => option.textContent === 'On-screen controller'))
                    if (!input) return false
                    input.value = 'controller'
                    input.dispatchEvent(new Event('change', {bubbles:true}))
                    return true
                })()
                """)), "the Android stream setup was missing the on-screen controller");
            clickControl(web, "button", "Start Remote Play");
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const elapsed = document.querySelector('.v3-playback-loading .v3-connection-elapsed')
                    return elapsed?.textContent.startsWith('Elapsed ') && !elapsed.textContent.endsWith('0:00')
                        && document.querySelector('.v3-playback-end')?.textContent.trim() === 'Cancel connection'
                })()
                """)), "the pending connection did not show its elapsed time and cancel action");
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const video = document.querySelector('#playerContainer video')
                    return window.remotePlayFixture.handshake && video?.videoWidth === 320
                        && video.videoHeight === 180 && video.currentTime > 0
                })()
                """)), "the powered-on Remote Play session did not render the fixture video");
            require("true".equals(evaluate(web, "window.remotePlayFixture.statusRetries === 1")),
                "a transient Xbox provisioning status failure was not retried");
            await(() -> "true".equals(evaluate(web, """
                JSON.stringify(window.remotePlayFixture.handshakeDeadlines) ===
                    '["provisioned:90000","answer:90000","ice-answer:45000"]'
                    && document.querySelector('.v3-playback-state')?.dataset.connected === 'true'
                """)), "Remote Play did not use separate SDP, ICE and peer connection deadlines");
            clickControl(web, "button[aria-label=\"Stream controls\"]", "Controls");
            await(() -> "true".equals(evaluate(web, "Boolean(document.querySelector('.v3-playback-tools:not([hidden])'))")),
                "stream controls did not open");
            clickControl(web, ".v3-playback-sections button", "Tracker");
            clickControl(web, ".v3-tracker button[aria-label=\"Pin Explorer\"]", "");
            clickControl(web, ".v3-tracker button", "Load more achievements");
            clickControl(web, ".v3-tracker button[aria-label=\"Pin Pathfinder\"]", "");
            clickControl(web, "button[aria-label=\"Close stream controls\"]", "");
            await(() -> "true".equals(evaluate(web, """
                document.querySelector('.v3-tracker-overlay')?.offsetWidth > 0
                    && document.querySelector('.v3-tracker-overlay progress')?.value === 2
                    && document.querySelectorAll('.v3-tracker-overlay .v3-goal').length === 2
                    && document.querySelector('.v3-playback-state')?.dataset.connected === 'true'
                """)), "Pinned objectives did not display during Remote Play");
            clickControl(web, "button[aria-label=\"Stream controls\"]", "Controls");
            clickControl(web, ".v3-tracker button", "Clear pins");
            await(() -> "true".equals(evaluate(web, "!document.querySelector('.v3-tracker-overlay')")),
                "Clearing tracked achievements left an overlay");
            clickControl(web, ".v3-playback-sections button", "Input");
            require("true".equals(evaluate(web, """
                (() => {
                    const select = document.querySelector('#playback-touch-opacity')
                    const video = document.querySelector('#playerContainer video')
                    if (!select || select.disabled || !video) return false
                    window.opacityProbe = {video, time: video.currentTime}
                    select.value = '50'
                    select.dispatchEvent(new Event('change', {bubbles:true}))
                    return true
                })()
                """)), "the on-screen controller opacity could not be adjusted during playback");
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const video = document.querySelector('#playerContainer video')
                    const stick = document.querySelector('.gl-stick-left')
                    const button = document.querySelector('.gl-touch-abxy button')
                    return Boolean(stick && button && getComputedStyle(stick).opacity === '0.5'
                        && getComputedStyle(button).opacity === '0.5' && video === window.opacityProbe.video
                        && video.currentTime > window.opacityProbe.time
                        && JSON.parse(localStorage.getItem('greenlight.v3.stream-preferences'))?.touchOverlayOpacity === 50)
                })()
                """)), "touch opacity did not apply live or persist");
            sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            await(() -> "true".equals(evaluate(web, """
                Boolean(document.querySelector('.v3-playback-tools[hidden]'))
                    && Boolean(document.querySelector('#playerContainer video')?.videoWidth)
                """)) && windowFocused(web), "Android Back did not close the tools while keeping the stream active");
            verifyTouchController(activity, web);
            verifyPlaybackToolbar(activity, web);
            verifyXboxIdleWarning(web);
            verifyXboxDisconnectReconnect(web);
            clickControl(web, "button", "End session");
            await(() -> "true".equals(evaluate(web, """
                JSON.stringify(window.remotePlayFixture.attempts) ===
                    '[["wake","power-on","play","ready","transfer","connect","provisioned","sdp","stop"],' +
                    '["play","ready","transfer","connect","provisioned","sdp","sdp-unavailable","answer","ice","ice-unavailable","ice-answer","stop"],' +
                    '["play","ready","transfer","connect","provisioned","sdp","sdp-unavailable","answer","ice","ice-unavailable","ice-answer","stop"]]'
                """)), "Remote Play request sequence or cleanup differed");
            await(() -> "true".equals(evaluate(web, """
                document.querySelector('h1')?.textContent === 'My Consoles'
                """)), "ending Remote Play did not return to the console list");
            clickControl(web, "nav a", "Cloud");
            await(() -> "true".equals(evaluate(web, """
                Boolean(document.querySelector('.v3-home-recent-card[href*="resume=last-console"]'))
                """)), "Home did not show the last played Xbox");
            await(() -> "true".equals(evaluate(web, """
                document.querySelectorAll('.v3-home-quick button.v3-home-recent-card').length === 1
                    && document.querySelector('.v3-home-quick button.v3-home-recent-card strong')?.textContent === 'Other Game'
                    && document.querySelector('.v3-showcase h3')?.textContent === 'Fixture Game'
                    && document.querySelector('.v3-showcase')?.scrollWidth <= document.querySelector('.v3-showcase')?.clientWidth + 1
                """)), "Xbox cloud history and Game Pass additions did not match the current library");
            clickControl(web, ".v3-showcase button", "See all");
            await(() -> "true".equals(evaluate(web, """
                document.querySelectorAll('.v3-game-link').length === 1
                    && document.querySelector('.v3-game-link strong')?.textContent === 'Fixture Game'
                """)), "Recently added did not filter cloud products");
            clickControl(web, ".v3-collections button", "Cloud history");
            await(() -> "true".equals(evaluate(web, """
                document.querySelectorAll('.v3-game-link').length === 1
                    && document.querySelector('.v3-game-link strong')?.textContent === 'Other Game'
                """)), "Cloud history did not filter by Xbox title");
            clickControl(web, ".v3-collections button", "All games");
            scrollAndTapWebControl(web, ".v3-home-recent-card[href*=\"resume=last-console\"]");
            await(() -> "true".equals(evaluate(web, """
                document.querySelector('h1')?.textContent === 'Fixture Awake Xbox'
                    && [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Start Remote Play')
                    && window.remotePlayFixture.attempts.length === 3
                """)), "the Home shortcut did not open the last Xbox setup without starting a stream");
            sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            await(() -> "true".equals(evaluate(web, """
                document.querySelector('h1')?.textContent === 'My Consoles' && !location.search
                """)), "Android Back reopened the last Xbox setup instead of returning to My Consoles");
            verifyConsoleLibrary(web);
            verifyConsolePower(web);
            verifyGuide(web);
            verifyMyGames(web);
            require("\"\"".equals(evaluate(web, "window.remotePlayFixture.failure")), "unexpected Remote Play request");
        } catch (AssertionError error) {
            throw new AssertionError(error.getMessage() + " (fixture: "
                + evaluate(web, "JSON.stringify(window.remotePlayFixture)") + ")", error);
        }
    }

    private void verifyMyGames(WebView web) {
        clickControl(web, ".v3-consoles-header a", "My Games");
        clickControl(web, ".v3-collections button", "Owned");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-my-games strong')?.textContent === 'Fixture Game'
                && document.querySelectorAll('.v3-my-games li').length === 1
                && document.querySelector('.v3-my-games').textContent.includes('Owned')
                && document.querySelector('.v3-library-card > .v3-button')?.textContent.trim() === 'Uninstall'
                && document.querySelector('.v3-library-progress progress')?.value === 2
                && document.querySelector('.v3-my-games').textContent.includes('Installed on Fixture Standby Xbox')
                && document.querySelector('.v3-my-games').textContent.includes('Drive not reported')
            """)), "missing drive information hid uninstall on an identified game");
        scrollAndTapWebControl(web, ".v3-library-open");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-library-hub:modal')?.textContent.includes('2h 5m')
                && document.querySelector('.v3-hub-stats')?.textContent.includes('75 / 500')
                && document.querySelector('.v3-library-hub a')?.href.includes('title=500')
            """)), "My Games did not show Xbox time played, Gamerscore and the correct title link");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('.v3-library-hub') && !!document.querySelector('.v3-library-open')
            """)), "Back did not close the game details");
        clickControl(web, ".v3-collections button", "Game Pass");
        clickControl(web, ".v3-my-games button", "Install on Xbox");
        clickControl(web, ".v3-game-command[open] button", "Install");
        clickControl(web, ".v3-game-command[open] button", "Done");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-library-card > .v3-button')?.textContent.trim() === 'Uninstall'
                && window.remotePlayFixture.gameCommands.join(',') === 'UninstallPackage,InstallPackages'
            """)), "install did not refresh the selected Xbox");
        clickControl(web, ".v3-android-navigation a", "Consoles");
    }

    private void verifyConsoleLibrary(WebView web) {
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-storage-open small')?.textContent === '525 GB free of 1.5 TB'
            """)), "console storage did not include expansion capacity");
        scrollAndTapWebControl(web, ".v3-storage-open");
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-console-library:modal .v3-installed-list li').length === 4
                && document.querySelectorAll('.v3-library-drives button').length === 2
                && document.querySelector('.v3-library-drives small')?.textContent === '125 GB free of 500 GB'
            """)), "Xbox library did not show installed titles and storage");
        scrollAndTapWebControl(web, ".v3-library-drives button:last-child");
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-installed-list li').length === 1
                && document.querySelector('.v3-installed-list strong')?.textContent === 'Fixture Game'
            """)), "storage filter included titles from another drive");
        scrollAndTapWebControl(web, ".v3-installed-controls > button");
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('.v3-installed-list details[open]')
                && document.querySelector('.v3-game-command[open]')?.textContent.includes('Fixture Awake Xbox')
                && document.querySelector('.v3-game-command[open]')?.textContent.includes('Expansion')
            """)), "uninstall was hidden or showed the wrong Xbox or drive");
        clickControl(web, ".v3-game-command[open] button", "Cancel");
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('.v3-game-command') && window.remotePlayFixture.gameCommands.length === 0
            """)), "cancelling uninstall submitted a command");
        scrollAndTapWebControl(web, ".v3-installed-list summary");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-installed-list details[open] a')?.href.includes('/achievements/?title=500')
            """)), "installed game did not link to title achievements");
        clickControl(web, ".v3-installed-controls > button", "Uninstall");
        clickControl(web, ".v3-game-command[open] button", "Uninstall");
        clickControl(web, ".v3-game-command[open] button", "Done");
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('.v3-game-command') && window.remotePlayFixture.gameCommands.join(',') === 'UninstallPackage'
            """)), "expected a single uninstall command for the selected Xbox");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('.v3-console-library') && document.activeElement?.matches('.v3-storage-open')
                && window.remotePlayFixture.manualPower.length === 0
            """)), "Android Back did not return to the selected Xbox without a power command");
    }

    private void verifyConsolePower(WebView web) {
        clickControl(web, "article button", "Power off", "Fixture Awake Xbox");
        clickControl(web, "dialog[open] button", "Cancel");
        require("0".equals(evaluate(web, "window.remotePlayFixture.manualPower.length")),
            "cancelling the power-off dialog sent an Xbox command");
        clickControl(web, "article button", "Power off", "Fixture Awake Xbox");
        clickControl(web, "dialog[open] button", "Power off Xbox");
        await(() -> "true".equals(evaluate(web, """
            window.remotePlayFixture.manualPower.join(',') === 'TurnOff'
                && document.querySelector('button[aria-label="Wake Fixture Awake Xbox"]')?.disabled === false
                && !document.querySelector('button[aria-label="Power off Fixture Awake Xbox"]')
                && document.querySelector('button[aria-label="Wake Fixture Awake Xbox"]')
                    .closest('article').querySelector('.v3-console-power')?.textContent.trim() === 'Standby'
            """)), "Xbox reporting standby did not replace Power off with Wake Xbox");
        clickControl(web, "article button", "Wake Xbox", "Fixture Awake Xbox");
        await(() -> "true".equals(evaluate(web, """
            window.remotePlayFixture.manualPower.join(',') === 'TurnOff,WakeUp'
                && document.querySelector('button[aria-label="Power off Fixture Awake Xbox"]')?.disabled === false
                && !document.querySelector('button[aria-label="Wake Fixture Awake Xbox"]')
            """)), "Wake Xbox did not refresh the card after Xbox reported it was on");
    }

    private void verifyPowerCommandPolicy() throws org.json.JSONException {
        String request = """
            {"destination":"Xbox","type":"Power","command":"%s","sessionId":"%s",
             "sourceId":"com.microsoft.smartglass","parameters":[],"linkedXboxId":"fixture-console"}
            """;
        String sessionId = UUID.randomUUID().toString();
        require(XboxTransport.allowsConsoleCommand(request.formatted("TurnOff", sessionId)), "native transport blocked TurnOff");
        require(XboxTransport.allowsConsoleCommand(request.formatted("WakeUp", sessionId)), "native transport blocked WakeUp");
        require(!XboxTransport.allowsConsoleCommand(request.formatted("Reboot", sessionId)), "native transport allowed an unsupported command");
        require(!XboxTransport.allowsConsoleCommand(request.formatted("TurnOff", "invalid")), "native transport allowed an invalid session ID");
        String shell = request.replace("Power", "Shell").replace("[]", "[{\"%s\":\"%s\"}]");
        require(XboxTransport.allowsConsoleCommand(shell.formatted("InstallPackages", sessionId, "bigCatIdList", "ABCD12345678")), "install blocked");
        require(XboxTransport.allowsConsoleCommand(shell.formatted("UninstallPackage", sessionId, "instanceId", "{12345678-1234-1234-1234-123456789012}#12345678-1234-1234-1234-123456789012")), "uninstall blocked");
        require(XboxTransport.allowsConsoleCommand(shell.formatted("ActivateApplicationWithOneStoreProductId", sessionId, "oneStoreProductId", "ABCD12345678")), "launch blocked");
        require(!XboxTransport.allowsConsoleCommand(shell.formatted("InstallPackages", sessionId, "bigCatIdList", "ABCD12345678,ABCD12345679")), "bulk install allowed");
        require(!XboxTransport.allowsConsoleCommand(shell.formatted("UninstallPackage", sessionId, "bigCatIdList", "ABCD12345678")), "wrong package selector allowed");
    }

    private void verifyGuide(WebView web) {
        String guideButton = ".v3-android-navigation button[aria-label=\"Open Guide\"]";
        tapWebControl(web, guideButton);
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('#v3-dashboard-guide:modal')?.querySelector('.v3-guide-console') === document.activeElement
            """)), "the Guide did not focus the last Xbox shortcut");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('#v3-dashboard-guide[open]')
                && document.querySelector('h1')?.textContent === 'My Consoles'
                && document.activeElement?.matches('.v3-android-navigation button')
            """)), "Android Back did not dismiss the Guide and restore focus");
        tapWebControl(web, guideButton);
        clickControl(web, "#v3-dashboard-guide[open] a", "Friends");
        await(() -> "true".equals(evaluate(web, "location.pathname === '/friends/' && !document.querySelector('#v3-dashboard-guide[open]')")),
            "Guide shortcut did not open Friends");
        tapWebControl(web, guideButton);
        // The dialog can exist in the DOM before WebView is ready to hit-test
        // it, especially on a software-rendered emulator after a route change.
        String shortcut = "#v3-dashboard-guide:modal .v3-guide-console[href*=\"resume=last-console\"]";
        await(() -> "true".equals(evaluate(web, """
            (() => {
                const target = document.querySelector('%s')
                if (!target || document.activeElement !== target) return false
                const {x, y, width, height} = target.getBoundingClientRect()
                return target.contains(document.elementFromPoint(x + width / 2, y + height / 2))
            })()
            """.formatted(shortcut))), "the last Xbox shortcut was not ready to receive a tap on Friends");
        awaitWebFrame(web);
        tapWebControl(web, shortcut);
        await(() -> "true".equals(evaluate(web, "location.pathname === '/consoles/'")),
            "tapping the Guide shortcut did not navigate to consoles");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('h1')?.textContent === 'Fixture Awake Xbox'
                && [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Start Remote Play')
                && window.remotePlayFixture.attempts.length === 3
            """)), "the Guide did not open the last Xbox setup without starting playback");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, "document.querySelector('h1')?.textContent === 'My Consoles' && !location.search")),
            "Android Back did not return to My Consoles after using the Guide");
    }

    private void verifyXboxIdleWarning(WebView web) {
        evaluate(web, """
            window.idleWarningVideo = document.querySelector('#playerContainer video');
            window.idleWarningTime = window.idleWarningVideo.currentTime;
            window.remotePlayFixture.notifyIdleWarning()
            """);
        await(() -> "true".equals(evaluate(web, """
            window.remotePlayFixture.idleWarningAcknowledgements === 1
                && Boolean(document.querySelector('button[aria-label="Dismiss Xbox idle warning"]'))
                && document.querySelector('.v3-playback-state')?.dataset.connected === 'true'
                && document.querySelector('#playerContainer video') === window.idleWarningVideo
                && window.idleWarningVideo.currentTime > window.idleWarningTime + 1
            """)), "the Xbox idle warning did not preserve the active video");
        clickControl(web, "button[aria-label=\"Dismiss Xbox idle warning\"]", "");
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('button[aria-label="Dismiss Xbox idle warning"]')
                && document.querySelector('#playerContainer video') === window.idleWarningVideo
            """)), "dismissing the Xbox idle warning interrupted the active video");
    }

    private void verifyXboxDisconnectReconnect(WebView web) {
        evaluate(web, """
            window.remotePlayFixture.setOnline(false);
            window.remotePlayFixture.notifyClientDisconnected()
            """);
        await(() -> "true".equals(evaluate(web, """
            window.remotePlayFixture.disconnectAcknowledgements === 1
                && document.querySelector('.v3-start-failure [role="alert"] p')?.textContent
                    === 'Xbox ended the session because it no longer detected this device.'
                && [...document.querySelectorAll('[role="status"]')].some(element =>
                    element.textContent === 'Waiting for this device to come back online.')
            """)), "Remote Play did not acknowledge the Xbox notice and wait for the device to return online");
        SystemClock.sleep(3300);
        require("true".equals(evaluate(web, """
            window.remotePlayFixture.attempts.length === 2
                && window.remotePlayFixture.attempts[1].at(-1) === 'ice-answer'
                && window.remotePlayFixture.offlineSessionRequests === 0
            """)), "automatic reconnect sent requests to Xbox while offline");
        evaluate(web, "window.remotePlayFixture.setOnline(true)");
        await(() -> "true".equals(evaluate(web, """
            window.remotePlayFixture.attempts.length === 3
                && window.remotePlayFixture.attempts[1].at(-1) === 'stop'
            """)), "automatic reconnect did not end the previous session before starting another");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-playback-state')?.dataset.connected === 'true'
                && document.querySelector('#playerContainer video')?.currentTime > 0
                && window.remotePlayFixture.attempts[2].at(-1) === 'ice-answer'
                && window.remotePlayFixture.canNotifyClientDisconnected
            """)), "Remote Play did not resume playback after returning online");
        evaluate(web, "window.remotePlayFixture.notifyClientDisconnected()");
        await(() -> "true".equals(evaluate(web, """
            window.remotePlayFixture.disconnectAcknowledgements === 2
                && document.querySelector('.v3-start-failure [role="alert"] p')?.textContent
                    === 'Xbox ended the session because it no longer detected this device.'
                && ![...document.querySelectorAll('button')].some(element =>
                    element.textContent.trim() === 'Cancel automatic reconnect')
                && window.remotePlayFixture.attempts.length === 3
            """)), "Remote Play did not limit the automatic reconnect to one attempt");
    }

    private void verifyTouchController(Activity activity, WebView web) {
        int orientation = activity.getRequestedOrientation();
        try {
            runOnMainSync(() -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const player = document.querySelector('#playerContainer')?.getBoundingClientRect()
                    const upperRow = document.querySelector('.gl-touch-shoulders')
                    const shoulders = upperRow?.getBoundingClientRect()
                    const buttons = [...(upperRow?.querySelectorAll('button') ?? [])].map(button => button.getBoundingClientRect())
                    const rowFits = buttons.length === 9 && buttons.every((button, index) => button.width > 0
                        && button.left >= shoulders.left && button.right <= shoulders.right
                        && (!index || buttons[index - 1].right <= button.left))
                    const dpad = document.querySelector('.gl-touch-dpad')?.getBoundingClientRect()
                    const stick = document.querySelector('.gl-stick-left')?.getBoundingClientRect()
                    const actionButtons = document.querySelector('.gl-touch-abxy')?.getBoundingClientRect()
                    const stage = document.querySelector('.v3-playback-viewport')?.getBoundingClientRect()
                    const roomy = stage?.height >= 500 && stage.width <= stage.height * 0.9
                    return innerHeight > innerWidth && rowFits && dpad?.right < stick?.left
                        && (roomy ? shoulders?.bottom <= player?.top && dpad?.top >= player?.bottom
                            && actionButtons?.top >= player?.bottom : dpad?.bottom <= player?.bottom)
                })()
                """)), "portrait touch controls overlapped the video or the left stick");
            int[] actionButton = webControlPoint(web, ".gl-touch-abxy button[aria-label=\"A\"]");
            long buttonDown = SystemClock.uptimeMillis();
            sendTouch(buttonDown, MotionEvent.ACTION_DOWN, actionButton[0], actionButton[1]);
            SystemClock.sleep(150);
            sendTouch(buttonDown, MotionEvent.ACTION_UP, actionButton[0], actionButton[1]);
            tapWebControl(web, ".gl-touch-shoulders button[aria-label=\"Left stick click\"]");
            tapWebControl(web, ".gl-touch-shoulders button[aria-label=\"Right stick click\"]");
            int[] stick = webControlPoint(web, ".gl-stick-left");
            long now = SystemClock.uptimeMillis();
            int drag = Math.round(20 * activity.getResources().getDisplayMetrics().density);
            sendTouch(now, MotionEvent.ACTION_DOWN, stick[0], stick[1]);
            sendTouch(now, MotionEvent.ACTION_MOVE, stick[0] + drag, stick[1]);
            SystemClock.sleep(100);
            sendTouch(now, MotionEvent.ACTION_UP, stick[0] + drag, stick[1]);
            await(() -> "true".equals(evaluate(web, "window.remotePlayFixture.touchInputPassed")),
                "touch did not send A and stick motion followed by release frames");
            await(() -> "true".equals(evaluate(web, "window.remotePlayFixture.stickClicksPassed")),
                "touch did not send both stick clicks followed by release frames");
        } finally {
            runOnMainSync(() -> activity.setRequestedOrientation(orientation));
        }
    }

    private void verifyPlaybackToolbar(Activity activity, WebView web) {
        int initialOrientation = activity.getRequestedOrientation();
        String wasLandscape = evaluate(web, "innerWidth > innerHeight");
        AtomicReference<ViewGroup> playerWindow = new AtomicReference<>();
        runOnMainSync(() -> playerWindow.set((ViewGroup) web.getParent().getParent()));
        try {
            runOnMainSync(() -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
            await(() -> "true".equals(evaluate(web, "innerWidth > innerHeight")) && fillsSafeArea(web),
                "the player did not rotate to landscape");
            require("true".equals(evaluate(web, """
                (() => {
                    const rect = selector => document.querySelector(selector)?.getBoundingClientRect()
                    return rect('.gl-touch-dpad')?.right < rect('.gl-stick-left')?.left
                        && rect('.gl-stick-right')?.right < rect('.gl-touch-abxy')?.left
                })()
                """)), "landscape touch buttons overlapped the sticks");
            verifyLandscapePictureFraming(web);
            evaluate(web, """
                window.playbackProbe = {
                    video: document.querySelector('#playerContainer video'),
                    height: document.querySelector('#playerContainer').getBoundingClientRect().height,
                }
                """);
            tapWebControl(web, "button[aria-label=\"Fullscreen\"]:enabled");
            await(() -> "true".equals(evaluate(web, """
                (() => {
                    const active = document.fullscreenElement
                    const player = document.querySelector('#playerContainer')
                    const toolbar = document.querySelector('.v3-playback-header')
                    return active?.classList.contains('web-fullscreen-surface')
                        && active.querySelector('.v3-playback[data-compact]')
                        && getComputedStyle(toolbar).display === 'none'
                        && player.getBoundingClientRect().height > window.playbackProbe.height
                        && player.querySelector('video') === window.playbackProbe.video
                })()
            """)) && fullscreenVisible(playerWindow.get()), "fullscreen did not enlarge the same video and collapse the toolbar");
            tapWebControl(web, "button[aria-label=\"Show playback toolbar\"]");
            await(() -> "true".equals(evaluate(web, """
                Boolean(document.querySelector('button[aria-label="Exit fullscreen"]')?.getBoundingClientRect().height)
                    && Boolean(document.querySelector('.v3-playback-end')?.getBoundingClientRect().height)
                """)), "the revealed fullscreen toolbar did not expose both exit actions");
            verifyFullscreenRecovery(web, playerWindow.get());
            tapWebControl(web, "button[aria-label=\"Hide playback toolbar\"]");
            await(() -> "true".equals(evaluate(web, "Boolean(document.querySelector('.v3-playback[data-compact]'))")),
                "the fullscreen toolbar could not be collapsed again");
            runOnMainSync(activity::onBackPressed);
            awaitPlaybackRestored(web, "Android Back");

            tapWebControl(web, "button[aria-label=\"Fullscreen\"]:enabled");
            await(() -> fullscreenVisible(playerWindow.get())
                && "true".equals(evaluate(web, "Boolean(document.fullscreenElement?.querySelector('.v3-playback[data-compact]'))")),
                "the same stream did not enter fullscreen again");
            tapWebControl(web, "button[aria-label=\"Show playback toolbar\"]");
            await(() -> "true".equals(evaluate(web, """
                Boolean(document.querySelector('button[aria-label="Exit fullscreen"]:enabled')?.getBoundingClientRect().height)
                """)), "the fullscreen exit button did not become usable");
            tapWebControl(web, "button[aria-label=\"Exit fullscreen\"]:enabled");
            awaitPlaybackRestored(web, "The fullscreen exit button");
        } catch (AssertionError error) {
            throw new AssertionError(error.getMessage() + " (fullscreen: " + fullscreenState(web) + ")", error);
        } finally {
            runOnMainSync(() -> activity.setRequestedOrientation(initialOrientation));
        }
        await(() -> wasLandscape.equals(evaluate(web, "innerWidth > innerHeight")) && fillsSafeArea(web),
            "the player did not settle after restoring rotation");
    }

    private void verifyFullscreenRecovery(WebView web, ViewGroup window) {
        evaluate(web, """
            window.fullscreenProbe = {element: document.fullscreenElement, frames: false}
            window.remotePlayFixture.interruptClientPeer(true)
            requestAnimationFrame(() => requestAnimationFrame(() => { window.fullscreenProbe.frames = true }))
            """);
        await(() -> fullscreenVisible(window) && "true".equals(evaluate(web, """
            Boolean(window.fullscreenProbe.frames
                && document.fullscreenElement === window.fullscreenProbe.element
                && document.querySelector('.v3-playback-loading')?.textContent.includes('Network interrupted')
                && document.querySelector('button[aria-label="Exit fullscreen"]:enabled'))
            """)), "the interruption did not keep native fullscreen and its exit control available");
        evaluate(web, "window.remotePlayFixture.interruptClientPeer(false)");
        await(() -> fullscreenVisible(window) && "true".equals(evaluate(web, """
            document.fullscreenElement === window.fullscreenProbe.element
                && document.querySelector('.v3-playback-state')?.dataset.connected === 'true'
                && document.querySelector('#playerContainer video') === window.playbackProbe.video
            """)), "the same video did not recover in fullscreen");
    }

    private void verifyLandscapePictureFraming(WebView web) {
        clickControl(web, "button[aria-label=\"Stream controls\"]", "Controls");
        clickControl(web, ".v3-playback-sections button", "Playback");
        require("true".equals(evaluate(web, """
            (() => {
                const select = document.querySelector('#playback-video-framing')
                const video = document.querySelector('#playerContainer video')
                if (!select || select.disabled || !video) return false
                window.framingProbe = {video, time: video.currentTime}
                select.value = 'fill'
                select.dispatchEvent(new Event('change', {bubbles:true}))
                return true
            })()
            """)), "the playback picture framing setting was unavailable");
        await(() -> "true".equals(evaluate(web, """
            (() => {
                const video = document.querySelector('#playerContainer video')
                const stage = document.querySelector('.v3-playback-viewport')?.getBoundingClientRect()
                const size = video?.getBoundingClientRect()
                return Boolean(size && stage && video === window.framingProbe.video
                    && video.currentTime > window.framingProbe.time && getComputedStyle(video).objectFit === 'cover'
                    && Math.abs(size.width - stage.width) < 1 && Math.abs(size.height - stage.height) < 1)
            })()
            """)), "landscape fill did not resize the playing video to the viewport");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, "Boolean(document.querySelector('.v3-playback-tools[hidden]'))")),
            "Android Back did not close the picture framing controls");
    }

    private void awaitPlaybackRestored(WebView web, String action) {
        await(() -> "true".equals(evaluate(web, """
            document.fullscreenElement === null && !document.querySelector('.v3-playback[data-compact]')
                && document.querySelector('#playerContainer video') === window.playbackProbe.video
            """)), action + " did not restore the regular toolbar while keeping the same stream");
        await(() -> fillsSafeArea(web), action + " restored playback but its view did not fill the safe area");
    }

    private String fullscreenState(WebView web) {
        String renderer = evaluate(web, """
            JSON.stringify({
                fullscreen: document.fullscreenElement !== null,
                compact: Boolean(document.querySelector('.v3-playback[data-compact]')),
                sameVideo: document.querySelector('#playerContainer video') === window.playbackProbe?.video,
                viewport: [innerWidth, innerHeight],
            })
            """);
        AtomicReference<String> nativeState = new AtomicReference<>();
        runOnMainSync(() -> {
            if (!(web.getParent() instanceof ViewGroup root) || !(root.getParent() instanceof ViewGroup window)) {
                nativeState.set("player detached");
                return;
            }
            WindowInsets insets = web.getRootWindowInsets();
            nativeState.set("overlay=" + (window.getChildCount() > 1)
                + ", windowFocused=" + window.hasWindowFocus()
                + ", webFocused=" + web.hasWindowFocus()
                + ", bars=" + (insets == null ? "unavailable" :
                    insets.isVisible(WindowInsets.Type.statusBars()) + "/" + insets.isVisible(WindowInsets.Type.navigationBars()))
                + ", view=" + web.getLeft() + "," + web.getTop() + "," + web.getRight() + "," + web.getBottom()
                + ", root=" + root.getWidth() + "x" + root.getHeight());
        });
        AccessibilityNodeInfo foreground = getUiAutomation().getRootInActiveWindow();
        return renderer + "; " + nativeState.get()
            + ", foreground=" + (foreground == null ? "unavailable" : foreground.getPackageName());
    }

    private void tapWebControl(WebView web, String selector) {
        int[] point = webControlPoint(web, selector);
        tap(point[0], point[1]);
    }

    private void awaitWebFrame(WebView web) {
        CountDownLatch ready = new CountDownLatch(1);
        runOnMainSync(() -> web.postVisualStateCallback(0, new WebView.VisualStateCallback() {
            @Override public void onComplete(long requestId) {
                web.postOnAnimation(ready::countDown);
            }
        }));
        try {
            require(ready.await(5, TimeUnit.SECONDS), "WebView did not draw the Guide");
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new AssertionError("Guide rendering interrupted", error);
        }
    }

    private void scrollAndTapWebControl(WebView web, String selector) {
        await(() -> "true".equals(evaluate(web, """
            (() => {
                const control = document.querySelector('%s')
                if (!control) return false
                control.scrollIntoView({block: 'center', inline: 'nearest'})
                const {x, y, width, height} = control.getBoundingClientRect()
                return control.contains(document.elementFromPoint(x + width / 2, y + height / 2))
            })()
            """.formatted(selector))), "control could not be scrolled into view: " + selector);
        tapWebControl(web, selector);
    }

    private int[] webControlPoint(WebView web, String selector) {
        String point = evaluate(web, """
            (() => {
                const control = document.querySelector('%s')
                if (!control) return ''
                const rect = control.getBoundingClientRect()
                if (!rect.width || !rect.height) return ''
                return [rect.x + rect.width / 2, rect.y + rect.height / 2]
                    .map(value => Math.round(value * devicePixelRatio)).join(',')
            })()
            """.formatted(selector));
        require(point != null && point.matches("\"[0-9]+,[0-9]+\""), "control tap position was missing: " + selector);
        String[] offset = point.substring(1, point.length() - 1).split(",");
        int[] location = new int[2];
        runOnMainSync(() -> {
            ViewGroup window = (ViewGroup) web.getParent().getParent();
            View surface = window.getChildCount() == 2 ? window.getChildAt(1) : web;
            surface.getLocationOnScreen(location);
        });
        location[0] += Integer.parseInt(offset[0]);
        location[1] += Integer.parseInt(offset[1]);
        return location;
    }

    @android.annotation.TargetApi(30)
    private boolean fillsSafeArea(WebView web) {
        AtomicReference<Boolean> fills = new AtomicReference<>(false);
        runOnMainSync(() -> {
            ViewGroup root = (ViewGroup) web.getParent();
            WindowInsets insets = web.getRootWindowInsets();
            if (insets == null || !insets.isVisible(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars())) return;
            android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            fills.set(web.getLeft() == safe.left && web.getTop() == safe.top
                && web.getRight() == root.getWidth() - safe.right && web.getBottom() == root.getHeight() - safe.bottom);
        });
        return fills.get();
    }

    private void verifyAndroidNavigation(Activity activity, WebView web) {
        int initialOrientation = activity.getRequestedOrientation();
        String wasLandscape = evaluate(web, "innerWidth > innerHeight");
        try {
            runOnMainSync(() -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
            await(() -> fillsSafeArea(web) && "true".equals(evaluate(web, """
                (() => {
                    const nav = document.querySelector('.v3-android-navigation')
                    const area = nav?.getBoundingClientRect()
                    return innerHeight > innerWidth && nav?.querySelectorAll('a').length === 5
                        && nav.querySelector('button[aria-label="Open Guide"]')?.getBoundingClientRect().width >= 44
                        && nav.querySelector('[aria-current="page"]')?.textContent === 'Consoles'
                        && !document.querySelector('.v3-sidebar') && Math.abs(area.bottom - innerHeight) < 1
                })()
                """)), "portrait navigation did not sit at the bottom of the safe area");
            runOnMainSync(() -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
            await(() -> fillsSafeArea(web) && "true".equals(evaluate(web, """
                (() => {
                    const nav = document.querySelector('.v3-android-navigation')?.getBoundingClientRect()
                    const main = document.querySelector('#dashboard-content')?.getBoundingClientRect()
                    return innerWidth > innerHeight && nav?.left === 0 && nav.right === main?.left
                        && Math.abs(nav.height - innerHeight) < 1
                })()
                """)), "landscape navigation did not sit next to the content");
        } finally {
            runOnMainSync(() -> activity.setRequestedOrientation(initialOrientation));
        }
        await(() -> wasLandscape.equals(evaluate(web, "innerWidth > innerHeight")) && fillsSafeArea(web) && windowFocused(web),
            "the dashboard did not settle after restoring rotation");
    }

    private void verifyNativeDiagnostics(WebView web) {
        clickControl(web, "nav a", "Settings");
        clickControl(web, ".v3-android-settings-nav button", "Compatibility");
        String point = evaluate(web, """
            (() => {
                const link = document.querySelector('a[href="/android/share-diagnostics"]')
                if (!link) return ''
                link.scrollIntoView({block: 'center'})
                const rect = link.getBoundingClientRect()
                return [rect.x + rect.width / 2, rect.y + rect.height / 2]
                    .map(value => Math.round(value * devicePixelRatio)).join(',')
            })()
            """);
        require(point != null && point.matches("\"[0-9]+,[0-9]+\""), "the diagnostics action was missing from Settings");
        String[] offset = point.substring(1, point.length() - 1).split(",");
        int[] location = new int[2];
        runOnMainSync(() -> web.getLocationOnScreen(location));
        tap(location[0] + Integer.parseInt(offset[0]), location[1] + Integer.parseInt(offset[1]));
        UiAutomation automation = getUiAutomation();
        await(() -> {
            AccessibilityNodeInfo dialog = automation.getRootInActiveWindow();
            return dialog != null && !dialog.findAccessibilityNodeInfosByText("Share connection diagnostics?").isEmpty();
        }, "the app did not open the native diagnostics confirmation");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> windowFocused(web), "the app did not regain focus after dismissing diagnostics");
    }

    private void verifyBackNavigation(WebView web) {
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('h1')?.textContent === 'Settings'
                && document.querySelectorAll('.v3-android-settings-nav button').length === 9
                && !document.querySelector('.v3-preference-section')
            """)), "Android Back did not return to the settings categories");
        clickControl(web, ".v3-android-settings-nav button", "Appearance");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('h1')?.textContent === 'Appearance' && Boolean(document.querySelector('#application-theme'))
            """)), "the Android appearance category did not open");
        clickControl(web, "button[aria-label=\"Back to settings\"]", "");
        await(() -> "true".equals(evaluate(web, "Boolean(document.querySelector('.v3-android-settings-nav'))")),
            "the in-app back button did not return to settings");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, "location.pathname === '/home/'")) && windowFocused(web),
            "Android Back did not return from Settings to Cloud");
        clickControl(web, "nav a", "Profile");
        evaluate(web, """
            (() => {
                const now = Date.now()
                const row = {engine:'v3', durationSeconds:600, averageFps:60, rtt95:25, quality:'good'}
                localStorage.setItem('greenlight.v3.session-history', JSON.stringify([
                    {...row, startedAt:now-60000, type:'home', outcome:'ended'},
                    {...row, startedAt:now-2*86400000, type:'cloud', outcome:'failed'},
                    {...row, startedAt:now-40*86400000, type:'home', outcome:'interrupted'},
                ]))
            })()
            """);
        clickControl(web, "main a", "Activity");
        await(() -> "true".equals(evaluate(web, "location.pathname === '/activity/'")), "profile activity did not open");
        verifySessionHistory(web);
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, "location.pathname === '/profile/'")) && windowFocused(web),
            "Android Back did not return from Activity to Profile");
    }

    private void verifyBrowsing(WebView web) {
        clickControl(web, "nav a", "Friends");
        await(() -> "true".equals(evaluate(web, "document.querySelectorAll('.v3-people li:not(.v3-people-group-heading)').length === 2")),
            "the friends fixture did not load");
        await(() -> "true".equals(evaluate(web, "document.querySelectorAll('.v3-friend-grid .v3-friend-tile').length === 2")),
            "Xbox activity controls were not available on Android");
        clickControl(web, ".v3-social-nav button", "Recent players");
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-recent-players li').length === 2
                && document.querySelector('.v3-recent-players strong')?.textContent === 'Recent Racer'
                && document.querySelector('.v3-recent-players li:last-child small')?.textContent.includes('Friend')
            """)), "PeopleHub players did not load in Xbox order");
        scrollAndTapWebControl(web, ".v3-recent-players button");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-friend-sheet:modal .v3-player-score')?.textContent.includes('18,000')
                && Boolean(document.querySelector('.v3-friend-sheet [data-state="offline"]'))
            """)), "the recent player's Xbox profile did not open");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('.v3-friend-sheet[open]') && document.activeElement?.matches('.v3-recent-players button')
            """)), "Back did not restore recent player focus");
        clickControl(web, ".v3-social-nav button", "Gamerscore");
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-leaderboard li').length === 2
                && document.querySelector('.v3-leaderboard [data-self="true"]')?.dataset.rank === '2'
                && document.querySelector('.v3-leaderboard button .v3-player-score')?.textContent.includes('30,500')
            """)), "the lifetime leaderboard did not rank shared scores");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, "Boolean(document.querySelector('.v3-online-friends'))")),
            "Back did not return from Gamerscore to Friends");
        scrollAndTapWebControl(web, ".v3-online-friends .v3-friend-tile");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-friend-sheet:modal .v3-xbox-presence-title')?.textContent === 'Fixture Game'
                && document.querySelector('.v3-player-about p')?.textContent === 'Fixture racer'
            """)), "Xbox friend activity did not load on Android");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            !document.querySelector('.v3-friend-sheet[open]')
                && location.pathname === '/friends/'
                && document.activeElement?.matches('.v3-online-friends .v3-friend-tile')
            """)), "Back did not close Xbox friend activity and restore focus");
        scrollAndTapWebControl(web, ".v3-friend-grid button[aria-label=\"Xbox activity for Online Fixture\"]");
        scrollAndTapWebControl(web, ".v3-friend-sheet[open] .v3-friend-cloud-link");
        await(() -> "true".equals(evaluate(web, """
            location.pathname === '/home/' && new URLSearchParams(location.search).get('search') === 'Fixture Game'
                && document.querySelectorAll('.v3-game-card').length === 1
                && document.querySelector('.v3-game-card strong')?.textContent === 'Fixture Game'
                && !document.querySelector('.v3-session')
            """)), "searching for a friend's game did not filter the Cloud Gaming library");
        clickControl(web, "nav a", "Friends");
        await(() -> "true".equals(evaluate(web, """
            (() => {
                const filter = [...document.querySelectorAll('.v3-friend-filters button')]
                    .find(button => !button.disabled && button.textContent.trim().startsWith('Offline'))
                if (!filter) return false
                filter.click()
                return true
            })()
            """)), "the offline filter was unavailable after returning to Friends");
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-people li:not(.v3-people-group-heading)').length === 1
                && document.querySelector('.v3-people li:not(.v3-people-group-heading) strong')?.textContent === 'Offline Fixture'
            """)), "the offline friends filter did not work");
        clickControl(web, "button", "Clear filters");
        await(() -> "true".equals(evaluate(web, "document.querySelectorAll('.v3-people li:not(.v3-people-group-heading)').length === 2")),
            "clearing the friends filter did not restore the list");
        clickControl(web, "nav a", "Profile");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-profile-banner .v3-xbox-presence-title')?.textContent === 'Fixture Game'
            """)), "Xbox profile activity did not load on Android");
        await(() -> "true".equals(evaluate(web, """
            document.querySelector('.v3-profile-game-card strong')?.textContent === 'Zero-point Fixture'
                && document.querySelector('.v3-profile-banner .v3-profile-metrics')?.textContent.includes('25,112')
            """)), "the Xbox-style profile game shelf or Gamerscore did not load");
        await(() -> "true".equals(evaluate(web, """
            [...document.querySelectorAll('.v3-profile-played strong')].map(item => item.textContent).join(',') === 'Fixture Game,Zero-point Fixture'
                && document.querySelector('.v3-profile-played')?.textContent.includes('2h 5m')
            """)), "recently played games did not follow visible Xbox play dates");
        scrollAndTapWebControl(web, ".v3-profile-played a");
        await(() -> "true".equals(evaluate(web, """
            new URLSearchParams(location.search).get('title') === '500'
                && document.querySelector('.v3-game-progress h1')?.textContent === 'Fixture Game'
                && document.querySelector('.v3-game-progress progress')?.max === 3
                && new URL(document.querySelector('.v3-game-progress a').href).searchParams.get('search') === 'Fixture Game'
            """)), "recently played did not open the game's achievement progress and Cloud Gaming search");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            location.pathname === '/profile/' && Boolean(document.querySelector('.v3-profile-played'))
            """)), "Android Back did not return to the Xbox profile");
        clickControl(web, "button", "Personalize profile");
        await(() -> "true".equals(evaluate(web, """
            Boolean(document.querySelector('#v3-profile-appearance:not([hidden]) input[type="file"]'))
            """)), "profile customization did not open from the header");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            location.pathname === '/profile/' && Boolean(document.querySelector('#v3-profile-appearance[hidden]'))
            """)), "Android Back did not close profile customization");
        clickControl(web, ".v3-profile-game-views button", "In progress");
        clickControl(web, "button", "Show more games");
        await(() -> "true".equals(evaluate(web, """
            [...document.querySelectorAll('.v3-profile-game-card strong')].map(item => item.textContent)
                .join(',') === 'Zero-point Fixture,Aaron Fixture'
            """)), "profile game filters did not include the next page of Xbox history");
        clickControl(web, "main a", "Achievements");
        await(() -> "true".equals(evaluate(web, """
            (() => {
                const filter = document.querySelector('select[aria-label="Filter achievement games"]')
                const summary = document.querySelector('.v3-achievement-summary')
                if (!filter || filter.disabled) return false
                if (filter.value !== 'all') {
                    filter.value = 'all'
                    filter.dispatchEvent(new Event('change', {bubbles:true}))
                    return false
                }
                return document.querySelectorAll('.v3-achievement-grid a').length === 4
                    && summary?.textContent.includes('25,112')
                    && summary.querySelector('article:nth-child(3) strong')?.textContent === '0'
            })()
            """)), "the unfiltered achievement game fixture did not load");
        evaluate(web, """
            (() => {
                const sort = document.querySelector('select[aria-label="Sort achievement games"]')
                sort.value = 'name'
                sort.dispatchEvent(new Event('change', {bubbles:true}))
            })()
            """);
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-achievement-grid a').length === 4
                && document.querySelector('.v3-achievement-grid h2')?.textContent === 'Aaron Fixture'
                && document.querySelector('.v3-achievement-summary article:nth-child(2) strong')?.textContent === '2+'
            """)), "achievement sorting did not include automatically loaded pages");
        evaluate(web, """
            (() => {
                const filter = document.querySelector('select[aria-label="Filter achievement games"]')
                filter.value = 'not-started'
                filter.dispatchEvent(new Event('change', {bubbles:true}))
            })()
            """);
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-achievement-grid a').length === 1
                && document.querySelector('.v3-achievement-grid h2')?.textContent === 'Quiet Fixture'
            """)), "the no-unlocks filter included a game with earned or unknown achievements");
        evaluate(web, "document.querySelector('.v3-achievement-grid a').click()");
        await(() -> "true".equals(evaluate(web, "document.querySelectorAll('.v3-achievement-grid li').length === 3")),
            "the game achievement details did not load");
        evaluate(web, """
            (() => {
                const search = document.querySelector('input[aria-label="Search achievements"]')
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'silver key')
                search.dispatchEvent(new Event('input', {bubbles:true}))
            })()
            """);
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-achievement-grid li').length === 1
                && document.querySelector('.v3-achievement-grid h2')?.textContent === 'Explorer'
            """)), "achievement search did not match the description");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, """
            location.pathname === '/achievements/' && !location.search
                && document.querySelector('.v3-achievement-grid h2')?.textContent === 'Quiet Fixture'
            """)), "Android Back did not return to the filtered achievement games");
        clickControl(web, "button", "Clear filters");
    }

    private void verifySessionHistory(WebView web) {
        await(() -> "true".equals(evaluate(web, """
            (() => {
                const cards = document.querySelector('.v3-history-cards')
                return cards?.getClientRects().length > 0 && cards.children.length === 3
                    && !document.querySelector('.v3-history-table')?.getClientRects().length
                    && cards.scrollWidth <= cards.clientWidth
            })()
            """)), "session history did not show cards within the phone width");
        evaluate(web, """
            (() => {
                const range = document.querySelector('#history-period')
                range.value = '7'
                range.dispatchEvent(new Event('change', {bubbles:true}))
            })()
            """);
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-history-card').length === 2
                && document.querySelector('.v3-activity-metrics dd')?.textContent === '2'
            """)), "the date range did not filter the cards and totals");
        evaluate(web, """
            (() => {
                const mode = document.querySelector('#history-mode')
                mode.value = 'home'
                mode.dispatchEvent(new Event('change', {bubbles:true}))
            })()
            """);
        await(() -> "true".equals(evaluate(web, """
            document.querySelectorAll('.v3-history-card').length === 1
                && document.querySelector('.v3-history-card h3')?.textContent === 'Remote Play'
                && document.querySelector('.v3-activity-metrics dd')?.textContent === '1'
            """)), "the date and mode filters did not combine");
    }

    private void verifyRemotePlayReport(WebView web) {
        await(() -> "true".equals(evaluate(web, """
            [...document.querySelectorAll('[role="alert"] h2')].some(node => node.textContent === 'Connection failed')
            """)), "Remote Play did not show the connection failure");
        clickControl(web, "summary", "Connection history and diagnostics");
        clickControl(web, "button", "Save to Activity");
        await(() -> "true".equals(evaluate(web, """
            (() => {
                const key = Object.keys(localStorage).find(key => key.startsWith('greenlight.v3.saved-diagnostic.'))
                if (!key) return false
                const {report} = JSON.parse(localStorage.getItem(key))
                const data = JSON.parse(report)
                const requests = data.androidRequests?.map(({step, status}) => step + ':' + status).join(',')
                window.remotePlayFixture.lastReport = {requests, reason: data.failureReason, state: data.state}
                if (requests !== 'wake:202,play:202,state:503,state:200,transfer:200,connect:204,sdp-send:503'
                    || data.failureReason !== 'sdp-exchange' || report.includes('fixture-')) return false
                localStorage.removeItem(key)
                return true
            })()
            """)), "Remote Play diagnostics did not contain the expected request outcomes");
    }

    private void clickControl(WebView web, String selector, String label) {
        clickControl(web, selector, label, "");
    }

    private void clickControl(WebView web, String selector, String label, String heading) {
        String script = """
            (() => {
                const heading = '%s'
                const control = [...document.querySelectorAll('%s')]
                    .find(node => node.textContent.trim() === '%s' && !node.disabled
                        && (!heading || node.closest('article')?.querySelector('h2')?.textContent === heading))
                if (!control) return false
                control.click()
                return true
            })()
            """.formatted(heading, selector, label);
        await(() -> "true".equals(evaluate(web, script)), "App control was unavailable: " + selector + " " + label + " " + heading);
    }

    private void verifyBridgeRejection(WebView web) {
        require("true".equals(evaluate(web, """
            (() => {
                const bridge = window.streamcloudXbox
                if (!bridge) return false
                const id = 987654321
                const previous = bridge.onmessage
                bridge.onmessage = event => {
                    const reply = JSON.parse(event.data)
                    if (reply.id !== id) return
                    bridge.onmessage = previous
                    window.xboxBridgeBlocked = reply.failure === 'blocked' && reply.status === 0 && reply.body === ''
                }
                bridge.postMessage(JSON.stringify({
                    id, url: 'https://appassets.androidplatform.net/trpc',
                    method: 'GET', headers: {}, body: null,
                }))
                return true
            })()
            """)), "Android Xbox bridge did not open");
        await(() -> "true".equals(evaluate(web, "window.xboxBridgeBlocked")),
            "Android Xbox bridge did not classify its route rejection");
    }

    private void verifyWebRtc(WebView web) {
        require(getTargetContext().checkSelfPermission(Manifest.permission.ACCESS_NETWORK_STATE)
            == PackageManager.PERMISSION_GRANTED, "Android WebView could not read network state");
        evaluate(web, """
            (() => {
                const sender = new RTCPeerConnection({iceServers: []})
                const receiver = new RTCPeerConnection({iceServers: []})
                const probe = window.peerProbe = {result: 'pending', phase: 'offer gathering'}
                const outgoing = sender.createDataChannel('remote-play-probe')
                receiver.ondatachannel = ({channel}) => {
                    channel.onmessage = ({data}) => channel.send(data)
                }
                const gather = async peer => {
                    await peer.setLocalDescription()
                    await new Promise(resolve => {
                        const complete = () => {
                            if (peer.iceGatheringState !== 'complete') return
                            peer.removeEventListener('icegatheringstatechange', complete)
                            resolve()
                        }
                        peer.addEventListener('icegatheringstatechange', complete)
                        complete()
                    })
                }
                const echo = new Promise(resolve => {
                    outgoing.onopen = () => outgoing.send('connected')
                    outgoing.onmessage = ({data}) => resolve(data)
                })
                const negotiate = async () => {
                    await gather(sender)
                    await receiver.setRemoteDescription(sender.localDescription)
                    probe.phase = 'answer gathering'
                    await gather(receiver)
                    await sender.setRemoteDescription(receiver.localDescription)
                    probe.phase = 'data channel echo'
                    return echo
                }
                const record = result => {
                    const candidates = peer => (peer.localDescription?.sdp.match(/^a=candidate:/gm) ?? []).length
                    Object.assign(probe, {
                        result,
                        online: navigator.onLine,
                        offerCandidates: candidates(sender),
                        answerCandidates: candidates(receiver),
                        offerIce: sender.iceConnectionState,
                        answerIce: receiver.iceConnectionState,
                    })
                }
                let deadline
                const timeout = new Promise(resolve => { deadline = setTimeout(() => resolve('timed out'), 8000) })
                Promise.race([negotiate(), timeout]).then(
                    record,
                    error => record(error.name)
                ).finally(() => {
                    clearTimeout(deadline)
                    sender.close()
                    receiver.close()
                })
            })()
            """);
        await(() -> "true".equals(evaluate(web, "Boolean(window.peerProbe && window.peerProbe.result !== 'pending')")),
            "the WebView ICE check did not report its result");
        require("\"connected\"".equals(evaluate(web, "window.peerProbe.result")),
            "the WebView ICE check failed: " + evaluate(web, "JSON.stringify(window.peerProbe)"));
    }

    private Activity openStandalone() {
        Intent intent = new Intent(getTargetContext(), MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return startActivitySync(intent);
    }

    private WebView loadedWebView(Activity activity) {
        waitForIdleSync();
        AtomicReference<WebView> browser = new AtomicReference<>();
        runOnMainSync(() -> browser.set(findWebView(activity.findViewById(android.R.id.content))));
        WebView web = browser.get();
        require(web != null, "standalone WebView did not open");
        await(() -> "\"complete\"".equals(evaluate(web, "document.readyState"))
            && "true".equals(evaluate(web, "location.origin === 'https://appassets.androidplatform.net'")),
            "packaged renderer did not load");
        return web;
    }

    private void verifyFullscreen(Activity activity, WebView web) {
        AtomicReference<ViewGroup> container = new AtomicReference<>();
        int[] point = new int[2];
        runOnMainSync(() -> {
            container.set((ViewGroup) web.getParent().getParent());
            web.getLocationOnScreen(point);
            point[0] += web.getWidth() / 2;
            point[1] += web.getHeight() / 2;
        });
        ViewGroup window = container.get();

        String installed = evaluate(web, """
            (() => {
                const player = document.createElement('div')
                player.id = 'fullscreen-fixture'
                Object.assign(player.style, {position:'fixed', inset:0, zIndex:100000, background:'#000'})
                const button = document.createElement('button')
                button.textContent = 'Enter fullscreen for the test player'
                Object.assign(button.style, {position:'absolute', inset:0, width:'100%', height:'100%'})
                button.onclick = () => player.requestFullscreen().catch(error => {
                    document.body.dataset.fullscreenError = error.name
                })
                player.appendChild(button)
                document.body.appendChild(player)
                return document.fullscreenEnabled
            })()
            """);
        require("true".equals(installed), "WebView reported fullscreen unavailable");
        tap(point[0], point[1]);
        await(() -> "\"fullscreen-fixture\"".equals(evaluate(web, "document.fullscreenElement?.id"))
            && fullscreenVisible(window), "fullscreen did not fill the Android window, request result: "
            + evaluate(web, "document.body.dataset.fullscreenError ?? 'pending'"));

        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        await(() -> "true".equals(evaluate(web, "document.fullscreenElement === null"))
            && restored(window, activity), "Android Back did not restore the same player view");
    }

    private void verifyArtworkPolicy(WebView web) {
        AtomicInteger cacheMode = new AtomicInteger();
        runOnMainSync(() -> cacheMode.set(web.getSettings().getCacheMode()));
        require(cacheMode.get() == WebSettings.LOAD_DEFAULT, "standalone WebView bypassed the HTTP cache");
        WebResourceResponse page = new PackagedClient(getTargetContext().getAssets()).load("/home/");
        try (InputStream ignored = page.getData()) {
            require(page.getStatusCode() == 200, "the bundled home page was missing");
            require("no-store".equals(page.getResponseHeaders().get("Cache-Control")),
                "the bundled home page was cacheable");
            String csp = page.getResponseHeaders().get("Content-Security-Policy");
            require(csp != null && csp.contains("img-src 'self' data: blob: " + XboxRequestPolicy.artworkSources() + ";"),
                "the bundled page artwork policy differed from the native request policy");
        } catch (IOException error) {
            throw new AssertionError("the bundled home page could not be closed", error);
        }
    }

    private void verifyFileSave(WebView web) {
        verifyExport(web, SETTINGS_NAME, "application/json", SETTINGS_BYTES);
        await(() -> windowFocused(web), "StreamCloud did not regain focus after saving");
        sendExport(web, SETTINGS_NAME, "application/json", SETTINGS_BYTES);
        UiAutomation automation = getUiAutomation();
        await(() -> {
            AccessibilityNodeInfo window = automation.getRootInActiveWindow();
            return window != null && window.getPackageName() != null
                && window.getPackageName().toString().endsWith("documentsui");
        }, "the Android file picker did not reopen");
        try (ParcelFileDescriptor ignored = automation.executeShellCommand("input keyevent 4")) {
            // Android Back dismisses the system picker.
        } catch (IOException error) {
            throw new AssertionError("the file picker could not be dismissed", error);
        }
        await(() -> "\"cancelled\"".equals(evaluate(web, "window.exportResult")), "cancelled save was not acknowledged");
    }

    private void verifyExport(WebView web, String name, String mime, String expected) {
        await(() -> windowFocused(web), "StreamCloud did not regain focus before saving " + name);
        sendExport(web, name, mime, expected);
        UiAutomation automation = getUiAutomation();
        await(() -> {
            AccessibilityNodeInfo window = automation.getRootInActiveWindow();
            if (window == null || window.getPackageName() == null
                || !window.getPackageName().toString().endsWith("documentsui")) return false;
            String packageName = window.getPackageName().toString();
            for (AccessibilityNodeInfo candidate : window.findAccessibilityNodeInfosByViewId(packageName + ":id/action_menu_save")) {
                if (clickControl(candidate)) return true;
            }
            for (AccessibilityNodeInfo candidate : window.findAccessibilityNodeInfosByText("Save")) {
                if (candidate.getText() != null && "Save".equalsIgnoreCase(candidate.getText().toString())
                    && clickControl(candidate)) return true;
            }
            return false;
        }, "the Android file picker did not offer a Save action");
        await(() -> "\"saved\"".equals(evaluate(web, "window.exportResult")), "file save was not acknowledged");

        ParcelFileDescriptor file = automation.executeShellCommand("cat /sdcard/Download/" + name);
        try (InputStream stream = new ParcelFileDescriptor.AutoCloseInputStream(file)) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[256];
            int count;
            while ((count = stream.read(buffer)) != -1) bytes.write(buffer, 0, count);
            require(expected.equals(bytes.toString(StandardCharsets.UTF_8.name())),
                "the exported file differed from the renderer bytes");
        } catch (IOException error) {
            throw new AssertionError("the exported file could not be read", error);
        }
    }

    private void verifyPreferencesReopen(Activity activity, WebView web) throws Exception {
        String key = "'greenlight.v3.stream-preferences'";
        String previous = evaluate(web, "localStorage.getItem(" + key + ")");
        evaluate(web, "localStorage.setItem(" + key + ", JSON.stringify({"
            + " ...JSON.parse(localStorage.getItem(" + key + ")), theme: 'midnight', accent: 'violet'}))");
        require("fixture-refresh".equals(new AndroidAuthStore(getTargetContext()).read()),
            "the Android refresh token was not persisted securely");
        runOnMainSync(activity::finish);
        waitForIdleSync();
        await(activity::isDestroyed, "the original standalone activity did not close");
        Activity reopenedActivity = openStandalone();
        WebView reopened = loadedWebView(reopenedActivity);
        try {
            await(() -> "true".equals(evaluate(reopened, """
                document.querySelector('.v3-appearance[data-theme="midnight"][data-accent="violet"]') !== null
                    && getComputedStyle(document.body).backgroundColor === 'rgb(12, 18, 33)'
                    && getComputedStyle(document.body).getPropertyValue('--v3-accent').trim() === '#d0b7ff'
                """)), "the renderer did not restore the saved appearance after reopening");
            require("true".equals(evaluate(reopened, "location.pathname === '/app/'")), "the APK did not reopen at the startup route");
            installRemotePlayFixture(reopened);
            await(() -> "true".equals(evaluate(reopened, """
                location.pathname === '/consoles/' || [...document.querySelectorAll('button')]
                    .some(node => node.textContent.trim() === 'Retry saved sign-in')
                """)), "the APK did not offer saved Xbox sign-in restoration", 30000);
            if (!"true".equals(evaluate(reopened, "location.pathname === '/consoles/'"))) {
                clickControl(reopened, "button", "Retry saved sign-in");
            }
            await(() -> "true".equals(evaluate(reopened, """
                location.pathname === '/consoles/' && document.querySelector('h1')?.textContent === 'My Consoles'
                """)), "the APK did not restore the saved Xbox sign-in after reopening");
            clickControl(reopened, "nav a", "Settings");
            clickControl(reopened, ".v3-android-settings-nav button", "Video & audio");
            await(() -> "true".equals(evaluate(reopened, """
                document.querySelector('#video-framing')?.value === 'fill'
                """)), "the APK did not restore the saved picture framing");
            sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            clickControl(reopened, ".v3-android-settings-nav button", "Controller");
            await(() -> "true".equals(evaluate(reopened, """
                document.querySelector('#touch-overlay-opacity')?.value === '50'
                """)), "the APK did not restore the saved touch opacity");
        } finally {
            String restore = "null".equals(previous) ? "localStorage.removeItem(" + key + ")"
                : "localStorage.setItem(" + key + ", " + previous + ")";
            evaluate(reopened, restore);
        }
        clickControl(reopened, "nav a", "Profile");
        clickControl(reopened, "button", "Sign out");
        clickControl(reopened, "button", "Confirm sign out");
        await(() -> "true".equals(evaluate(reopened, """
            [...document.querySelectorAll('button')].some(node => node.textContent.trim() === 'Sign in with Microsoft')
            """)), "sign-out did not clear the Android account");
        require(new AndroidAuthStore(getTargetContext()).read() == null,
            "sign-out left the Android refresh token in secure storage");
        runOnMainSync(reopenedActivity::finish);
        waitForIdleSync();
        await(reopenedActivity::isDestroyed, "the reopened standalone activity did not close");
        Activity signedOutActivity = openStandalone();
        WebView signedOut = loadedWebView(signedOutActivity);
        await(() -> "true".equals(evaluate(signedOut, """
            [...document.querySelectorAll('button')].some(node => node.textContent.trim() === 'Sign in with Microsoft')
            """)), "the signed-out Android account was restored after reopening", 30000);
    }

    private void verifySettingsImport(WebView web) {
        await(() -> windowFocused(web), "StreamCloud did not regain focus after cancelling the picker");
        require("true".equals(evaluate(web, """
            (() => {
                const input = document.createElement('input')
                input.type = 'file'
                input.accept = '.json,application/json'
                Object.assign(input.style, {position:'absolute', inset:0, width:'100%', height:'100%'})
                input.onchange = async () => {
                    window.importResult = await input.files[0].text()
                }
                document.getElementById('fullscreen-fixture').replaceChildren(input)
                return true
            })()
            """)), "JSON import fixture could not be installed");
        int[] point = new int[2];
        runOnMainSync(() -> {
            web.getLocationOnScreen(point);
            point[0] += web.getWidth() / 2;
            point[1] += web.getHeight() / 2;
        });
        tap(point[0], point[1]);
        UiAutomation automation = getUiAutomation();
        await(() -> {
            AccessibilityNodeInfo window = automation.getRootInActiveWindow();
            if (window == null || window.getPackageName() == null
                || !window.getPackageName().toString().endsWith("documentsui")) return false;
            for (AccessibilityNodeInfo candidate : window.findAccessibilityNodeInfosByText(SETTINGS_NAME)) {
                if (candidate.getText() == null || !SETTINGS_NAME.contentEquals(candidate.getText())) continue;
                if (clickControl(candidate)) return true;
            }
            return false;
        }, "the Android file picker did not show the saved JSON file");
        await(() -> "true".equals(evaluate(web, "window.importResult === '{\"fixture\":true}'")),
            "the renderer could not read the selected JSON bytes");
    }

    private boolean windowFocused(WebView web) {
        AtomicReference<Boolean> focused = new AtomicReference<>(false);
        runOnMainSync(() -> focused.set(web.hasWindowFocus()));
        return focused.get();
    }

    private static boolean clickControl(AccessibilityNodeInfo candidate) {
        for (AccessibilityNodeInfo node = candidate; node != null; node = node.getParent()) {
            if (node.isClickable() && node.isEnabled()) return node.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        }
        return false;
    }

    private void sendExport(WebView web, String name, String mime, String contents) {
        byte[] bytes = contents.getBytes(StandardCharsets.UTF_8);
        require("true".equals(evaluate(web, """
            (() => {
                const bridge = window.greenlightExport
                if (!bridge) return false
                const id = '%s'
                const base64 = '%s'
                const post = (action, data) => bridge.postMessage(JSON.stringify({id, action, ...data}))
                let step = 0
                window.exportResult = 'pending'
                bridge.onmessage = event => {
                    const reply = JSON.parse(event.data)
                    if (reply.id !== id) return
                    if (reply.state !== 'ready') {
                        window.exportResult = reply.state
                    } else if (step++ === 0) {
                        post('chunk', {offset: 0, base64})
                    } else {
                        post('save', {})
                    }
                }
                post('begin', {name:'%s', mime:'%s', size:%d})
                return true
            })()
            """.formatted(UUID.randomUUID(), Base64.getEncoder().encodeToString(bytes), name, mime, bytes.length))),
            "the packaged renderer could not start a file export");
    }

    @android.annotation.TargetApi(30)
    private boolean fullscreenVisible(ViewGroup window) {
        AtomicReference<Boolean> visible = new AtomicReference<>(false);
        runOnMainSync(() -> {
            if (window.getChildCount() != 2) return;
            View nativeView = window.getChildAt(1);
            WindowInsets insets = nativeView.getRootWindowInsets();
            visible.set(nativeView.getWidth() == window.getWidth() && nativeView.getHeight() == window.getHeight()
                && insets != null && !insets.isVisible(WindowInsets.Type.statusBars())
                && !insets.isVisible(WindowInsets.Type.navigationBars()));
        });
        return visible.get();
    }

    private boolean restored(ViewGroup window, Activity activity) {
        AtomicReference<Boolean> ready = new AtomicReference<>(false);
        runOnMainSync(() -> ready.set(window.getChildCount() == 1 && !activity.isFinishing() && activity.hasWindowFocus()));
        return ready.get();
    }

    private void tap(int x, int y) {
        long now = SystemClock.uptimeMillis();
        for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
            sendTouch(now, action, x, y);
        }
    }

    private void sendTouch(long down, int action, int x, int y) {
        MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0);
        try { sendPointerSync(event); } finally { event.recycle(); }
    }

    private String evaluate(WebView web, String script) {
        AtomicReference<String> result = new AtomicReference<>();
        AtomicReference<String> url = new AtomicReference<>();
        CountDownLatch finished = new CountDownLatch(1);
        runOnMainSync(() -> {
            url.set(web.getUrl());
            web.evaluateJavascript(script, value -> {
                result.set(value);
                finished.countDown();
            });
        });
        try {
            String expression = script.replaceAll("\\s+", " ");
            if (expression.length() > 100) expression = expression.substring(0, 100);
            require(finished.await(3, TimeUnit.SECONDS),
                "WebView did not answer JavaScript at " + url.get() + " for " + expression);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new AssertionError("WebView verification interrupted", error);
        }
        return result.get();
    }

    private static WebView findWebView(View view) {
        if (view instanceof WebView web) return web;
        if (view instanceof ViewGroup group) {
            for (int index = 0; index < group.getChildCount(); index++) {
                WebView candidate = findWebView(group.getChildAt(index));
                if (candidate != null) return candidate;
            }
        }
        return null;
    }

    private static void await(BooleanSupplier accepted, String failure) {
        await(accepted, failure, 10000);
    }

    private static void await(BooleanSupplier accepted, String failure, long timeoutMs) {
        long deadline = SystemClock.elapsedRealtime() + timeoutMs;
        do {
            if (accepted.getAsBoolean()) return;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < deadline);
        throw new AssertionError(failure);
    }

    private static void require(boolean condition, String failure) {
        if (!condition) throw new AssertionError(failure);
    }
}
