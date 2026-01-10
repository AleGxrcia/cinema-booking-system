using CinemaBookingSystem.Modules.Showtimes.Application.Abstractions.Data;
using CinemaBookingSystem.Modules.Showtimes.Infrastructure.Data.Contexts;
using CinemaBookingSystem.Modules.Showtimes.Infrastructure.Data.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace CinemaBookingSystem.Modules.Showtimes.Infrastructure;

public static class ServiceRegistration
{
    public static IServiceCollection AddShowtimesInfrastructure(
        this IServiceCollection services, 
        IConfiguration configuration)
    {
        services.AddDbContext<ShowtimesDbContext>((sp, options) =>
        {
            options.UseNpgsql(configuration.GetConnectionString("DefaultConnection"));
            options.AddInterceptors(sp.GetServices<ISaveChangesInterceptor>());
            options.UseSnakeCaseNamingConvention();
        });

        services.AddScoped<IUnitOfWork, UnitOfWork>();

        return services;
    }
}

