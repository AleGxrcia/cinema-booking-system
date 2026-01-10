using CinemaBookingSystem.Modules.Showtimes.Application.Abstractions.Data;
using CinemaBookingSystem.Modules.Showtimes.Infrastructure.Data.Contexts;

namespace CinemaBookingSystem.Modules.Showtimes.Infrastructure.Data.Persistence;

public class UnitOfWork(ShowtimesDbContext context) : IUnitOfWork
{
    public async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        return await context.SaveChangesAsync(cancellationToken);
    }
}

