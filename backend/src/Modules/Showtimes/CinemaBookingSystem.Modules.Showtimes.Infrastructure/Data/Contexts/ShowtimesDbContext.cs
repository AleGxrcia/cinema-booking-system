using CinemaBookingSystem.Modules.Showtimes.Domain.Entities;
using CinemaBookingSystem.Shared.Infrastructure.Data.Schemas;
using Microsoft.EntityFrameworkCore;

namespace CinemaBookingSystem.Modules.Showtimes.Infrastructure.Data.Contexts;

public class ShowtimesDbContext : DbContext
{
    public ShowtimesDbContext(DbContextOptions<ShowtimesDbContext> options) : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema("showtimes");

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ShowtimesDbContext).Assembly);

        base.OnModelCreating(modelBuilder);
    }
}

