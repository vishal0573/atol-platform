import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:dio/dio.dart';

/// Tasks (M07): lists, detail, one-tap acknowledge (through the outbox so it
/// works offline) and "need help" escalation.
class TasksRepository {
  TasksRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
  });

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;

  static String ackPath(String id) => '/tasks/$id/acknowledge';
  static String escalatePath(String id) => '/tasks/$id/escalate';
  static String reassignPath(String id) => '/tasks/$id/reassign';
  static String escalationAckPath(String id, int level) =>
      '/tasks/$id/escalations/$level/acknowledge';

  /// Task id from an outbox path, or null.
  static String? taskIdOf(String path) =>
      RegExp('^/tasks/([^/]+)/').firstMatch(path)?.group(1);

  /// [team] lists the people reporting to me instead of my own tasks.
  Future<Cached<List<AtolTask>>> list({required bool team}) => cache.fetch(
    key: 'tasks:${team ? 'team' : 'mine'}',
    load: () => guardApi(
      () => fetchAllPages(
        (page) async => (await dio.get<dynamic>(
          '/tasks',
          queryParameters: {
            if (team) 'team': true else 'mine': true,
            'status': 'OPEN,ACKNOWLEDGED,PAUSED',
            'page': page,
            'pageSize': 100,
          },
        )).data,
      ),
    ),
    parse: (j) => asJsonList(j).map(AtolTask.fromJson).toList(),
  );

  Future<Cached<AtolTask>> detail(String id) => cache.fetch(
    key: 'task:$id',
    load: () =>
        guardApi(() async => (await dio.get<dynamic>('/tasks/$id')).data),
    parse: (j) => AtolTask.fromJson(asJsonMap(j)),
  );

  /// ALREADY_ACKNOWLEDGED (another phone, or a replay) counts as done.
  static const _alreadyDone = {'ALREADY_ACKNOWLEDGED'};

  Future<SubmitResult> acknowledge(String id) => submitter.submit(
    method: 'POST',
    path: ackPath(id),
    okCodes: _alreadyDone,
  );

  Future<SubmitResult> acknowledgeEscalation(String id, int level) =>
      submitter.submit(
        method: 'POST',
        path: escalationAckPath(id, level),
        okCodes: _alreadyDone,
      );

  Future<SubmitResult> needHelp(String id, String reason) => submitter.submit(
    method: 'POST',
    path: escalatePath(id),
    body: {'reason': reason.trim()},
  );

  /// Active colleagues for the reassign picker (`GET /employees`, scoped by
  /// the server to what the caller may see).
  Future<List<TaskPerson>> searchPeople(String query) => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/employees',
      queryParameters: {
        'status': 'ACTIVE',
        'page': 1,
        'pageSize': 20,
        if (query.trim().isNotEmpty) 'q': query.trim(),
      },
    );
    return asJsonList(res.data).map(TaskPerson.fromJson).toList();
  });

  /// Online only: handing a task over must not wait in a queue while the
  /// escalation clock runs. The reason is mandatory.
  Future<void> reassign(String id, String assigneeId, String reason) =>
      guardApi(
        () => dio.post<dynamic>(
          reassignPath(id),
          data: {'assigneeId': assigneeId, 'reason': reason.trim()},
        ),
      );
}
