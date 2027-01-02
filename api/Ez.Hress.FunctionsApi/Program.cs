using Azure.Data.Tables;
using Microsoft.Azure.Functions.Worker;
using Ez.Hress.Administration.DataAccess;
using Ez.Hress.Administration.UseCases;
using Ez.Hress.Albums.DataAccess;
using Ez.Hress.Albums.UseCases;
using Ez.Hress.BeerRater.DataAccess;
using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Chat.DataAccess;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Events.DataAccess;
using Ez.Hress.Events.UseCases;
using Ez.Hress.FunctionsApi;
using Ez.Hress.FunctionsApi.Notifications;
using Ez.Hress.Hardhead.DataAccess;
using Ez.Hress.Hardhead.UseCases;
using Ez.Hress.MajorEvents.DataAccess;
using Ez.Hress.MajorEvents.UseCases;
using Ez.Hress.Notifications.DataAccess;
using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Scripts.DataAccess;
using Ez.Hress.Scripts.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Ez.Hress.UserProfile.DataAccess;
using Ez.Hress.UserProfile.UseCases;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json;

var config = new ConfigurationBuilder()
           .AddJsonFile("host.json", optional: true)
           .AddEnvironmentVariables()
           .Build();

string dbConnectionString = config["Ez.Hress.Database.ConnectionString"];
DbConnectionInfo dbConnectionInfo = new(dbConnectionString);
string contentStorageConnectionString = config["Ez.Hress.Shared.ContentStorage.ConnectionString"];

string authServiceKey = config["Ez.Hress.Shared.Authentication.AuthServiceKey"] ?? string.Empty;
string issuer = config["Ez.Hress.Shared.Authentication.Issuer"] ?? string.Empty;
string audience = config["Ez.Hress.Shared.Authentication.Audience"] ?? string.Empty;
string? authServiceUrl = config["Ez.Hress.Shared.Authentication.AuthServiceUrl"];

IConfigurationDataAccess configurationDataAccess = new ConfigurationSqlAccess(dbConnectionInfo);
config = new ConfigurationBuilder()
    .AddConfiguration(config)
    .Add(new HressConfigurationSource(configurationDataAccess))
    .Build();

var host = new HostBuilder()
    // LoginEnded runs first, so that the web app learns when a login has been ended.
    .ConfigureFunctionsWebApplication(builder => builder
        .UseMiddleware<LoginEndedMiddleware>()
        .UseMiddleware<LoginRequiredMiddleware>())
    .ConfigureServices(services =>
    {
        services.AddApplicationInsightsTelemetryWorkerService();
        services.ConfigureFunctionsApplicationInsights();
        services.AddMvcCore().AddNewtonsoftJson(options =>
        {
            options.SerializerSettings.NullValueHandling = NullValueHandling.Ignore;
            options.SerializerSettings.DefaultValueHandling = DefaultValueHandling.Ignore;
        });

       ConfigureServices(services, config);
    })
    // This is for facilitating the logging functionality.
    .ConfigureAppConfiguration((hostContext, config) => config
        .AddJsonFile("host.json", optional: true)
        .AddEnvironmentVariables()
        .Add(new HressConfigurationSource(configurationDataAccess)))
    .ConfigureLogging((hostingContext, logging) =>
    {
        logging.AddConfiguration(hostingContext.Configuration.GetSection("Logging"));
        logging.Services.Configure<LoggerFilterOptions>(options =>
        {
            LoggerFilterRule defaultRule = options?.Rules?.FirstOrDefault(rule => rule.ProviderName
                == "Microsoft.Extensions.Logging.ApplicationInsights.ApplicationInsightsLoggerProvider");
            if (defaultRule is not null)
                options.Rules.Remove(defaultRule);
        });
    })
    .Build();

host.Run();

void ConfigureServices(IServiceCollection services, IConfigurationRoot config)
{
    // Connection details
    services.AddSingleton(dbConnectionInfo);
    services.AddSingleton(new BlobConnectionInfo(contentStorageConnectionString));

    // Types
    services.AddSingleton<ITypeDataAccess, TypeSqlAccess>();
    services.AddSingleton<ITypeInteractor, TypeInteractor>();

    // Clients
    services.AddSingleton(new TableClient(contentStorageConnectionString, "DinnerPartyElection"));
    services.AddSingleton(new TableClient(contentStorageConnectionString, "HardheadVotes"));

    // Register the list of TableClients
    services.AddSingleton<IList<TableClient>>(sp => 
        sp.GetServices<TableClient>().ToList());

    // Authentication
    services.AddSingleton(new AuthenticationInfo(authServiceKey, issuer, audience));
    services.AddSingleton<TokenValidator>();
    services.AddMemoryCache();
    services.AddSingleton<LoginStatusInteractor>();
    // Without the address, logins that have been ended work until the token expires.
    if (Uri.TryCreate(authServiceUrl, UriKind.Absolute, out var authServiceUri))
    {
        // Kept for as long as the API runs, so connections are renewed now and then to notice a new address.
        var handler = new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(15) };
        services.AddSingleton<ILoginStatusDataAccess>(_ => new LoginStatusHttpAccess(new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(30) }, authServiceUri));
    }

    // User
    services.AddSingleton<IUserDataAccess, UserSqlDataAccess>();
    services.AddSingleton<IUserInteractor, UserInteractor>();

    services.AddSingleton<IUserProfileDataAccess, UserProfileSqlDataAccess>();
    services.AddSingleton<UserProfileInteractor>();

    // Menu
    services.AddSingleton<IMenuDataAccess, MenuSqlDataAccess>();
    services.AddSingleton<MenuInteractor>();

    // Notifications
    services.AddSingleton<INotificationDataAccess, NotificationTableAccess>(sp => new NotificationTableAccess(sp.GetRequiredService<BlobConnectionInfo>(), sp.GetRequiredService<ILogger<NotificationTableAccess>>()));
    services.AddSingleton<INotificationSeenDataAccess, NotificationSeenTableAccess>(sp => new NotificationSeenTableAccess(sp.GetRequiredService<BlobConnectionInfo>(), sp.GetRequiredService<ILogger<NotificationSeenTableAccess>>()));
    services.AddSingleton<IPushSubscriptionDataAccess, PushSubscriptionTableAccess>(sp => new PushSubscriptionTableAccess(sp.GetRequiredService<BlobConnectionInfo>(), sp.GetRequiredService<ILogger<PushSubscriptionTableAccess>>()));
    services.AddSingleton<IPushQueue, PushQueueStorageAccess>(sp => new PushQueueStorageAccess(sp.GetRequiredService<BlobConnectionInfo>(), sp.GetRequiredService<ILogger<PushQueueStorageAccess>>()));
    services.AddSingleton<NotificationInteractor>();
    services.AddSingleton(new VapidPublicKey(config["Ez.Hress.Notifications.Vapid.PublicKey"] ?? ""));

    // News
    services.AddSingleton<INewsDataAccess, NewsSqlDataAccess>();
    services.AddSingleton<NewsInteractor>();
    services.AddSingleton<INewsCommentDataAccess, NewsCommentSqlDataAccess>();
    services.AddSingleton<NewsCommentInteractor>();

    // Chat
    services.AddSingleton<IChatDataAccess, ChatSqlDataAccess>();
    services.AddSingleton<ChatInteractor>();
    services.AddSingleton<IChatThreadDataAccess, ChatThreadSqlDataAccess>();
    services.AddSingleton<ChatThreadInteractor>();

    // Events
    services.AddSingleton<IEventDataAccess, EventSqlDataAccess>();
    services.AddSingleton<EventInteractor>();
    services.AddSingleton<IEventConnectionDataAccess, EventConnectionSqlDataAccess>();
    services.AddSingleton<EventConnectionInteractor>();
    services.AddSingleton<IEventRsvpDataAccess, EventRsvpSqlDataAccess>();
    services.AddSingleton<EventRsvpInteractor>();
    services.AddSingleton<IEventChatDataAccess, EventChatSqlDataAccess>();
    _ = int.TryParse(config[EventChatInteractor.CategorySetting], out var eventChatCategoryID);
    services.AddSingleton(sp => new EventChatInteractor(sp.GetRequiredService<IEventDataAccess>(), sp.GetRequiredService<IEventChatDataAccess>(), sp.GetRequiredService<IEventRsvpDataAccess>(), sp.GetRequiredService<ChatInteractor>(), sp.GetRequiredService<NotificationInteractor>(), eventChatCategoryID, sp.GetRequiredService<ILogger<EventChatInteractor>>()));
    services.AddSingleton<IChatLinkProvider>(sp => new EventChatLinkProvider(eventChatCategoryID, sp.GetRequiredService<DbConnectionInfo>(), sp.GetRequiredService<ILogger<EventChatLinkProvider>>()));

    // Dinner Party
    services.AddSingleton<IDinnerPartyDataAccess, DinnerPartySqlDataAccess>();
    services.AddSingleton<DinnerPartyInteractor>();

    // Mission
    services.AddSingleton<IMissionDataAccess, MissionSqlAccess>();
    services.AddSingleton<MissionInteractor>();

    // Hressleikur
    services.AddSingleton<IHressGameDataAccess, HressGameSqlAccess>();
    services.AddSingleton<HressGameInteractor>();

    // Image
    services.AddSingleton<IImageInfoDataAccess, ImageInfoSqlDataAccess>();
    services.AddSingleton<IImageContentDataAccess, ImageContentHttpDataAccess>();
    services.AddSingleton<IImageContentDataAccess, ImageContentRelativeDataAccess>();
    services.AddSingleton<IImageContentDataAccess, MediaContentBlobDataAccess>();
    services.AddSingleton<IList<IImageContentDataAccess>>(sp => 
        sp.GetServices<IImageContentDataAccess>().ToList());
    services.AddSingleton<ImageInteractor>();

    // Video
    services.AddSingleton<IVideoContentDataAccess, MediaContentBlobDataAccess>();
    services.AddSingleton<IVideoInfoDataAccess, VideoInfoTableAccess>();
    services.AddSingleton<VideoInteractor>();

    // Albums
    services.AddSingleton<IAlbumDataAccess, AlbumSqlDataAccess>();
    services.AddSingleton<AlbumInteractor>();

    // Election (Shared)
    services.AddSingleton<ElectionInteractor>();
    services.AddSingleton<IElectionVoterDataAccess, ElectionSqlAccess>();
    services.AddSingleton<IElectionVoteDataAccess, ElectionVoteTableAccess>();

    // Hardhead
    services.AddSingleton<HardheadInteractor>();
    services.AddSingleton<HardheadParser>();
    services.AddSingleton<IHardheadDataAccess, HardheadSqlAccess>();

    // Hardhead - Movie
    services.AddSingleton<MovieInteractor>();
    services.AddSingleton<IMovieDataAccess, MovieSqlAccess>();
    services.AddSingleton<IMovieInformationDataAccess, MovieInformationDataAccess>();

    // Hardhead Election
    services.AddSingleton<HardheadElectionInteractor>();
    services.AddSingleton<IHardheadElectionDataAccess, HardheadElectionSqlAccess>();

    // Hardhead - Award
    services.AddSingleton<IAwardDataAccess, AwardSqlAccess>();
    services.AddSingleton<HardheadAwardInteractor>();
    services.AddSingleton<AwardNominateInteractor>();
    services.AddSingleton<IAwardNominateDataAccess, AwardNominateTableDataAccess>();
    services.AddSingleton<AwardNominationInteractor>();
    services.AddSingleton<IAwardNominationDataAccess, AwardNominateTableDataAccess>();

    // Hardhead - Stats
    services.AddSingleton<IHardheadStatisticsDataAccess, HardheadStatisticSqlDataAccess>();
    services.AddSingleton<HardheadStatisticsInteractor>();

    // Hardhead - Rules
    services.AddSingleton<IRuleChangeDataAccess, RuleChangeTableDataAccess>();
    services.AddSingleton<IRuleDataAccess, RuleSqlDataAccess>();
    services.AddSingleton<RuleInteractor>();

    // Hardhead - PostElection
    services.AddSingleton<PostElectionInteractor>();

    // Translation
    services.AddHttpClient();
    services.AddSingleton<ITranslationDataAccess, TranslationSqlDataAccess>();
    services.AddSingleton<TranslationService>();

    // BeerRater
    var beerStorage = config["Ez.Hress.BeerRater.Storage.ConnectionString"];
    var beerConnection = new BlobConnectionInfo(string.IsNullOrEmpty(beerStorage) ? config["Ez.Hress.Shared.ContentStorage.ConnectionString"]! : beerStorage);
    services.AddSingleton<IBeerSeasonDataAccess>(sp => new BeerSeasonTableAccess(beerConnection, sp.GetRequiredService<ILogger<BeerSeasonTableAccess>>()));
    services.AddSingleton<IBeerSeasonTypeDataAccess, HressTypeAccess>();
    services.AddSingleton<SeasonInteractor>();
    services.AddSingleton<IBeerDataAccess>(sp => new BeerTableAccess(beerConnection, sp.GetRequiredService<ILogger<BeerTableAccess>>()));
    services.AddSingleton<BeerInteractor>();
    services.AddSingleton<BeerCatalogInteractor>();
    services.AddSingleton(new BeerAdmins(config["Ez.Hress.BeerRater.AdminUserIDs"]));
    services.AddSingleton<BeerEditInteractor>();
    services.AddSingleton<IBeerRatingDataAccess>(sp => new BeerRatingTableAccess(beerConnection, sp.GetRequiredService<ILogger<BeerRatingTableAccess>>()));
    services.AddSingleton<RankingInteractor>();
    services.AddSingleton<SummaryInteractor>();
    services.AddSingleton<IBeerMemberDataAccess, HressMemberAccess>();
    services.AddSingleton<RatingInteractor>();
    services.AddSingleton<IBeerChatThreadDataAccess>(sp => new BeerChatThreadTableAccess(beerConnection, sp.GetRequiredService<ILogger<BeerChatThreadTableAccess>>()));
    _ = int.TryParse(config[HressChatAccess.CategorySetting], out var beerChatCategoryID);
    services.AddSingleton<IBeerChatDataAccess>(sp => new HressChatAccess(sp.GetRequiredService<ChatInteractor>(), sp.GetRequiredService<ImageInteractor>(), beerChatCategoryID, sp.GetRequiredService<ILogger<HressChatAccess>>()));
    services.AddSingleton<BeerActivityInteractor>();
    services.AddSingleton<BeerChatInteractor>();
    services.AddSingleton<IChatLinkProvider>(sp => new BeerChatLinkProvider(beerChatCategoryID, sp.GetRequiredService<SeasonInteractor>(), sp.GetRequiredService<BeerInteractor>(), sp.GetRequiredService<IBeerChatThreadDataAccess>(), sp.GetRequiredService<ILogger<BeerChatLinkProvider>>()));
}
