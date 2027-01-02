using Ruruka.Desktop.Settings;

namespace Ruruka.Desktop.Tests;

public sealed class ListRuleTests : IDisposable
{
    private readonly string _path = Path.Combine(Path.GetTempPath(), $"ruruka-rules-{Guid.NewGuid():N}.json");

    public void Dispose() => File.Delete(_path);

    private static ListRule Rule(string name = "Completed [OVA]", string type = "ANIME") =>
        new() { Type = type, ListName = name, Statuses = ["COMPLETED"], Formats = ["OVA"] };

    [Fact]
    public void Problem_AcceptsTheSameNameOnceForEachType()
    {
        Assert.Null(ListRuleCheck.Problem([Rule("Completed"), Rule("Completed", "MANGA")]));
    }

    [Fact]
    public void Problem_RefusesTwoRulesForOneList()
    {
        Assert.NotNull(ListRuleCheck.Problem([Rule(), Rule()]));
    }

    [Fact]
    public void Problem_RefusesARuleWithoutConditions()
    {
        Assert.NotNull(ListRuleCheck.Problem([new ListRule { Type = "ANIME", ListName = "Tout" }]));
    }

    [Fact]
    public void Problem_RefusesUnknownValues()
    {
        Assert.NotNull(ListRuleCheck.Problem([Rule() with { Statuses = ["WATCHING"] }]));
        Assert.NotNull(ListRuleCheck.Problem([Rule() with { MediaStatuses = ["AIRING"] }]));
        Assert.NotNull(ListRuleCheck.Problem([Rule() with { Formats = ["VHS"] }]));
        Assert.NotNull(ListRuleCheck.Problem([Rule() with { Type = "NOVEL" }]));
        Assert.NotNull(ListRuleCheck.Problem([Rule(" ")]));
    }

    [Fact]
    public void Problem_AcceptsANameInDecoratedLetters()
    {
        Assert.Null(ListRuleCheck.Problem([Rule("𝑊𝑎𝑡𝑐ℎ𝑖𝑛𝑔 [𝐴𝑖𝑟𝑖𝑛𝑔]")]));
    }

    [Fact]
    public void Rules_ComeBackFromTheSettingsFile()
    {
        new SettingsStore(_path).Apply(new SettingsPatch { AreListRulesApplied = true, ListRulesViewerId = 42, StatusListDisplay = "hide", ListRules = [Rule()] });

        var reloaded = new SettingsStore(_path).Current.ToPublic();

        Assert.True(reloaded.AreListRulesApplied);
        Assert.Equal(42, reloaded.ListRulesViewerId);
        Assert.Equal("hide", reloaded.StatusListDisplay);
        var rule = Assert.Single(reloaded.ListRules);
        Assert.Equal("Completed [OVA]", rule.ListName);
        Assert.Equal(["OVA"], rule.Formats);
        Assert.Empty(rule.Genres);
    }

    [Fact]
    public void Apply_KeepsTheRulesWhenThePatchLeavesThemOut()
    {
        var store = new SettingsStore(_path);
        store.Apply(new SettingsPatch { ListRules = [Rule()] });
        store.Apply(new SettingsPatch { AreListRulesApplied = true });

        Assert.Single(store.Current.ListRules);
    }
}
