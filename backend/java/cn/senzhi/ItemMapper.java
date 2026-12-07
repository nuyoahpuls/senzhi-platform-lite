package cn.senzhi;

import java.util.*;
import org.apache.ibatis.annotations.*;

@Mapper
public interface ItemMapper {
  Item one(long id);

  void insert(Item row);

  void update(Item row);

  List<Item> list(
      @Param("a") Actor actor,
      @Param("f") Values filter,
      @Param("limit") int limit,
      @Param("offset") int offset);

  long count(@Param("a") Actor actor, @Param("f") Values filter);

  List<Item> relatedSpecies(long id);

  Item withOwner(long id);

  cn.senzhi.field.ProjectRoster projectRoster(long id);

  List<Item> favoritesWithSpecies(long id);
}
