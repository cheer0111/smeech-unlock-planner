using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("史密奇解锁助手")]
[assembly: AssemblyProduct("史密奇解锁助手")]
[assembly: AssemblyDescription("金铲铲之战与云顶之弈 S19 史密奇解锁和纹章分配工具")]
[assembly: AssemblyVersion("19.1.1.0")]
[assembly: AssemblyFileVersion("19.1.1.0")]
[assembly: AssemblyInformationalVersion("1.1.0")]

internal static class Program
{
    internal const string Title = "史密奇解锁助手";

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr LoadLibraryEx(string path, IntPtr reserved, uint flags);

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            var localData = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (String.IsNullOrWhiteSpace(localData))
                localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

            var appData = Path.Combine(localData, "SmeechPlanner");
            var bundle = Unpack(appData);
            var runtime = Path.Combine(bundle, "sdk");
            AppDomain.CurrentDomain.AssemblyResolve += (sender, message) =>
            {
                var name = new AssemblyName(message.Name).Name;
                if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms")
                    return null;
                return Assembly.LoadFrom(Path.Combine(runtime, name + ".dll"));
            };

            const uint SearchDllLoadDir = 0x100;
            const uint SearchSystem32 = 0x800;
            var path = Path.Combine(runtime, "WebView2Loader.dll");
            if (LoadLibraryEx(path, IntPtr.Zero, SearchDllLoadDir | SearchSystem32) == IntPtr.Zero)
                throw new Win32Exception(Marshal.GetLastWin32Error(), "无法加载 WebView2 组件。");

            RunWindow(Path.Combine(bundle, "dist"), Path.Combine(appData, "Profile"));
        }
        catch (Exception error)
        {
            MessageBox.Show("启动失败。\n\n" + error.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    // Keep references to WebView2 outside the bootstrap method until the bundled assemblies are available.
    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void RunWindow(string assets, string profile)
    {
        using (var window = new PlannerWindow(assets, profile)) Application.Run(window);
    }

    private static string Unpack(string appData)
    {
        var bundles = Path.Combine(Path.GetFullPath(appData), "Bundles");
        Directory.CreateDirectory(bundles);
        using (var archive = Assembly.GetExecutingAssembly().GetManifestResourceStream("Planner.Bundle"))
        {
            if (archive == null) throw new InvalidDataException("应用资源缺失。");
            string version;
            using (var hash = SHA256.Create())
                version = BitConverter.ToString(hash.ComputeHash(archive)).Replace("-", "").ToLowerInvariant();

            var target = Path.Combine(bundles, version);
            if (Directory.Exists(target)) return target;
            var stage = Path.Combine(bundles, "build-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(stage);
            try
            {
                archive.Position = 0;
                using (var zip = new ZipArchive(archive, ZipArchiveMode.Read, true))
                {
                    var prefix = Path.GetFullPath(stage) + Path.DirectorySeparatorChar;
                    foreach (var entry in zip.Entries)
                    {
                        var file = Path.GetFullPath(Path.Combine(stage, entry.FullName));
                        if (!file.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) || String.IsNullOrEmpty(entry.Name))
                            throw new InvalidDataException("应用资源路径有误。");
                        Directory.CreateDirectory(Path.GetDirectoryName(file));
                        entry.ExtractToFile(file);
                    }
                }
                try { Directory.Move(stage, target); }
                catch (IOException) { if (!Directory.Exists(target)) throw; }
                return target;
            }
            finally
            {
                var bundlePrefix = bundles + Path.DirectorySeparatorChar;
                var staging = Path.GetFullPath(stage);
                if (staging.StartsWith(bundlePrefix, StringComparison.OrdinalIgnoreCase) && Directory.Exists(staging))
                    Directory.Delete(staging, true);
            }
        }
    }
}

internal sealed class PlannerWindow : Form
{
    private const string AppHost = "smeech-planner.example";
    private static readonly Color Background = Color.FromArgb(21, 17, 30);
    private readonly WebView2 view;
    private readonly string assets;
    private readonly string profile;

    internal PlannerWindow(string assets, string profile)
    {
        this.assets = assets;
        this.profile = profile;
        Text = Program.Title;
        StartPosition = FormStartPosition.CenterScreen;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Background;
        ClientSize = new Size(1150, 790);
        MinimumSize = new Size(370, 550);
        view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Background };
        Controls.Add(view);
        Shown += LoadPlanner;
    }

    private async void LoadPlanner(object sender, EventArgs args)
    {
        try
        {
            var environment = await CoreWebView2Environment.CreateAsync(null, profile);
            await view.EnsureCoreWebView2Async(environment);
            var browser = view.CoreWebView2;
            browser.Settings.AreHostObjectsAllowed = false;
            browser.Settings.IsWebMessageEnabled = false;
            browser.Settings.AreDevToolsEnabled = false;
            browser.SetVirtualHostNameToFolderMapping(AppHost, assets, CoreWebView2HostResourceAccessKind.DenyCors);
            browser.NavigationStarting += KeepPlannerInWindow;
            browser.NewWindowRequested += OpenReference;
            browser.Navigate("https://" + AppHost + "/index.html");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            var answer = MessageBox.Show("此电脑需要 Microsoft Edge WebView2 运行时。是否打开微软下载页？",
                Program.Title, MessageBoxButtons.YesNo, MessageBoxIcon.Information);
            if (answer == DialogResult.Yes) LaunchUrl("https://developer.microsoft.com/microsoft-edge/webview2/");
            Close();
        }
        catch (Exception error)
        {
            MessageBox.Show("无法打开工具。\n\n" + error.Message, Program.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private static void KeepPlannerInWindow(object sender, CoreWebView2NavigationStartingEventArgs args)
    {
        Uri uri;
        args.Cancel = !(Uri.TryCreate(args.Uri, UriKind.Absolute, out uri) &&
            uri.Scheme == Uri.UriSchemeHttps && String.Equals(uri.Host, AppHost, StringComparison.OrdinalIgnoreCase));
    }

    private static void OpenReference(object sender, CoreWebView2NewWindowRequestedEventArgs args)
    {
        args.Handled = true;
        Uri uri;
        if (args.IsUserInitiated && Uri.TryCreate(args.Uri, UriKind.Absolute, out uri) && uri.Scheme == Uri.UriSchemeHttps)
            LaunchUrl(uri.AbsoluteUri);
    }

    private static void LaunchUrl(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch (Win32Exception error)
        {
            MessageBox.Show(error.Message, Program.Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }
}
