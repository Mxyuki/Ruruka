using Ruruka.Desktop.Windowing;

namespace Ruruka.Desktop.Bridge.Modules;

/// <summary>The buttons and drag area of the title bar drawn by the UI, the quit handshake and opened links.</summary>
/// <param name="onReadyToQuit">Called once the UI has finished its work after "window.closing".</param>
/// <param name="takeMediaLink">The anime of a ruruka:// link waiting for the UI, once.</param>
/// <param name="quit">Really quits the app, even when the close button hides it to the notification area.</param>
internal sealed class WindowModule(Form window, Action onReadyToQuit, Func<int?> takeMediaLink, Action quit) : IBridgeModule
{
    public void Register(BridgeRouter router)
    {
        router.Register("window.minimize", () => Run(() => window.WindowState = FormWindowState.Minimized));
        router.Register("window.toggleMaximize", () => Run(ToggleMaximize));
        router.Register("window.close", () => Run(window.Close));
        router.Register("window.quit", () => Run(quit));
        router.Register("window.startDrag", () => Run(() => WindowChrome.StartDrag(window.Handle)));
        router.Register("window.startResize", () => Run(StartResizeTop));
        router.Register("window.readyToQuit", () =>
        {
            onReadyToQuit();
            return Task.FromResult(true);
        });
        router.Register("window.takeMediaLink", () => Task.FromResult(takeMediaLink()));
    }

    private void ToggleMaximize() =>
        window.WindowState = window.WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;

    private void StartResizeTop()
    {
        if (window.WindowState == FormWindowState.Normal) WindowChrome.StartResizeTop(window.Handle);
    }

    // The move and resize loops block until the mouse is released, so the reply is sent first.
    private Task<bool> Run(Action action)
    {
        window.BeginInvoke(action);
        return Task.FromResult(true);
    }
}
