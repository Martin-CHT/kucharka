package cz.martincht.kucharka;

import static org.junit.Assert.*;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public final class CookbookTest {
    private String evaluate(ActivityScenario<MainActivity> app, String script) throws Exception {
        LinkedBlockingQueue<String> answer = new LinkedBlockingQueue<>();
        app.onActivity(activity -> {
            ViewGroup root = activity.findViewById(android.R.id.content);
            assertTrue("Android System WebView must support web messages", root.getChildAt(0) instanceof WebView);
            ((WebView) root.getChildAt(0)).evaluateJavascript(script, answer::offer);
        });
        String result = answer.poll(10, TimeUnit.SECONDS);
        assertNotNull("WebView did not respond", result);
        return result;
    }

    private void waitFor(ActivityScenario<MainActivity> app, String condition) throws Exception {
        for (int i = 0; i < 80; i++) {
            if ("true".equals(evaluate(app, "Boolean(" + condition + ")"))) return;
            Thread.sleep(250);
        }
        fail("Timed out waiting for " + condition + " on " +
                evaluate(app, "document.title + ' / ' + document.querySelector('#entryStatus')?.textContent"));
    }

    @Test public void openConfiguredLoginForm() throws Exception {
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            waitFor(app, "document.querySelector('#onlineCredentials iframe')?.style.height");
        }
    }

    @Test public void persistLocalCookbookAndSignOut() throws Exception {
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            waitFor(app, "document.querySelector('[data-action=entry-local-menu]')");
            evaluate(app, "document.querySelector('[data-action=entry-local-menu]').click()");
            waitFor(app, "document.querySelector('[data-action=entry-create]')");
            evaluate(app, "document.querySelector('[data-action=entry-create]').click()");
            waitFor(app, "document.querySelector('[data-form=local-create]')");
            evaluate(app, "document.querySelector('[name=name]').value='Android Test';" +
                    "document.querySelector('[name=password]').value=document.querySelector('[name=repeat]').value='1234';" +
                    "document.querySelector('[data-form=local-create]').requestSubmit()");
            waitFor(app, "!document.querySelector('.shell').hidden && document.querySelector('.empty')");
            evaluate(app, "document.querySelector('[data-action=new]').click()");
            waitFor(app, "document.querySelector('[data-field=title]')");
            evaluate(app, "const title=document.querySelector('[data-field=title]'); title.value='Test receptu';" +
                    "title.dispatchEvent(new Event('input',{bubbles:true}))");
            Thread.sleep(1000);
            app.recreate();
            waitFor(app, "document.querySelector('.recipe-card h3')?.textContent === 'Test receptu'");
            assertEquals("0", evaluate(app, "sessionStorage.length"));
            evaluate(app, "document.querySelector('[data-action=open]').click()");
            waitFor(app, "document.querySelector('[data-action=phone-screen]')");
            evaluate(app, "document.querySelector('[data-action=phone-screen]').click()");
            waitFor(app, "document.querySelector('[data-action=phone-screen]').getAttribute('aria-pressed')==='true'");
            evaluate(app, "CookPhone.back();document.querySelector('[data-action=settings]').click()");
            waitFor(app, "document.querySelector('[data-action=logout]')");
            evaluate(app, "document.querySelector('[data-action=logout]').click()");
            waitFor(app, "document.querySelector('[data-action=entry-local-menu]')");
            app.recreate();
            waitFor(app, "document.querySelector('[data-action=entry-local-menu]')");
        }
    }
}
