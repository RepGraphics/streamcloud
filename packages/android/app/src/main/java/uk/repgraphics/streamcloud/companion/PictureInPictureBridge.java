package uk.repgraphics.streamcloud.companion;

import android.webkit.WebView;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;

final class PictureInPictureBridge implements AutoCloseable {
    private static final String NAME = "greenlightPictureInPicture";
    private final MainActivity activity;
    private final WebView web;
    private final String origin;

    static boolean supported() {
        return WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
    }

    PictureInPictureBridge(MainActivity activity, WebView web, String origin) {
        this.activity = activity;
        this.web = web;
        this.origin = origin;
        WebViewCompat.addWebMessageListener(web, NAME, Collections.singleton(origin),
            (view, message, source, mainFrame, reply) -> {
                if (view == web && mainFrame && source != null && origin.equals(source.toString())
                    && message.getType() == WebMessageCompat.TYPE_STRING
                    && "enter".equals(message.getData())) {
                    activity.runOnUiThread(() -> activity.enterPictureInPictureFromWeb(web, origin));
                }
            });
    }

    @Override public void close() {
        try { WebViewCompat.removeWebMessageListener(web, NAME); }
        catch (IllegalStateException ignored) { /* The renderer may already be gone. */ }
    }
}
