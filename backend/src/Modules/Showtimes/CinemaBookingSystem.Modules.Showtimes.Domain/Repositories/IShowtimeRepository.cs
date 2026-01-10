using CinemaBookingSystem.Modules.Showtimes.Domain.Entities;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Repositories;

public interface IShowtimeRepository
{
    Task<Showtime?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    
    Task<List<Showtime>> GetByAuditoriumAndTimeRangeAsync(
        Guid cinemaHallId,
        DateTime startTime,
        DateTime endTime,
        CancellationToken cancellationToken = default);
    
    Task<List<Showtime>> GetByMovieIdAsync(
        Guid movieId,
        CancellationToken cancellationToken = default);

    Task<bool> HasOverlapAsync(
        Guid cinemaHallId, 
        DateTime startTime, 
        DateTime endTime, 
        Guid? excludeShowtimeId = null,
        CancellationToken cancellationToken = default);
    
    void Add(Showtime showtime);
    void Remove(Showtime showtime);
}
